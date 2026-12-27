import asyncio
import logging
from datetime import datetime, timedelta, timezone

from sqlalchemy import and_, or_, select, update
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from backend.celery_app import celery_app, get_setup_utils
from backend.config import settings
from backend.database.models import Asset, ConversationMessage
from backend.utils.idempotency_manager import IdempotencyManager

logger = logging.getLogger(__name__)


async def recover_uploaded_documents(db, publish, now: datetime) -> int:
    dispatched_at = Asset.extra_metadata["processing_wakeup_at"].as_string()
    started_at = Asset.extra_metadata["processing_started_at"].as_float()
    stale_processing_cutoff = (now - timedelta(seconds=settings.celery_task_time_limit + 60)).timestamp()
    statement = (
        select(Asset)
        .where(
            or_(
                and_(Asset.status == "uploaded", Asset.created_at <= now - timedelta(minutes=1)),
                and_(
                    Asset.status == "processing",
                    or_(started_at.is_(None), started_at <= stale_processing_cutoff),
                ),
            ),
            or_(dispatched_at.is_(None), dispatched_at <= (now - timedelta(minutes=5)).isoformat()),
        )
        .order_by(dispatched_at.asc().nulls_first(), Asset.id)
        .limit(100)
        .with_for_update(skip_locked=True)
    )
    assets = (await db.scalars(statement)).all()
    asset_ids = [asset.id for asset in assets]
    for asset in assets:
        asset.extra_metadata = {
            **(asset.extra_metadata or {}),
            "processing_wakeup_at": now.isoformat(),
        }
    await db.commit()

    dispatched = 0
    for asset_id in asset_ids:
        try:
            publish(asset_id)
            dispatched += 1
        except Exception:
            logger.warning("Could not publish recovered document processing job for asset %s", asset_id)
            break
    return dispatched


async def _recover_uploaded_documents() -> int:
    from backend.tasks.file_processing import process_document_task

    def publish(asset_id: int) -> None:
        process_document_task.apply_async(kwargs={"asset_id": asset_id}, retry=False)

    engine = create_async_engine(settings.database_url, pool_pre_ping=True)
    try:
        async with async_sessionmaker(engine, expire_on_commit=False)() as db:
            return await recover_uploaded_documents(db, publish, datetime.now(timezone.utc))
    finally:
        await engine.dispose()


@celery_app.task(name="backend.tasks.maintenance.recover_uploaded_documents", ignore_result=True)
def recover_uploaded_documents_task():
    return asyncio.run(_recover_uploaded_documents())


@celery_app.task(
    bind=True,
    name="backend.tasks.maintenance.clean_celery_executions_table",
    autoretry_for=(Exception,),
    retry_kwargs={"max_retries": 3, "countdown": 60},
    queue="default",
)
def clean_celery_executions_table(self):
    return asyncio.run(_clean_celery_executions_table())


@celery_app.task(
    bind=True,
    name="backend.tasks.maintenance.clean_expired_telegram_raw_payloads",
    autoretry_for=(Exception,),
    retry_kwargs={"max_retries": 3, "countdown": 60},
    queue="default",
)
def clean_expired_telegram_raw_payloads(self):
    return asyncio.run(_clean_expired_telegram_raw_payloads())


async def _clean_celery_executions_table():
    db_engine = None

    try:
        (
            db_engine,
            session_maker,
            document_loader,
            chunking_service,
            embedding_service,
            vector_db,
            file_service,
        ) = await get_setup_utils()

        idempotency_manager = IdempotencyManager()

        async with session_maker() as db:
            deleted_count = await idempotency_manager.cleanup_old_tasks(
                db=db,
                time_retention=86400,  # 24 hours
            )

        logger.info(f"Cleaned old celery task executions: {deleted_count}")
        return {
            "status": "success",
            "deleted_count": deleted_count,
        }

    except Exception as e:
        logger.error(f"Failed to clean celery task executions: {str(e)}")
        raise

    finally:
        try:
            if db_engine:
                await db_engine.dispose()
        except Exception as e:
            logger.error(f"Error during cleanup: {str(e)}")


async def _clean_expired_telegram_raw_payloads():
    db_engine = None

    try:
        (
            db_engine,
            session_maker,
            document_loader,
            chunking_service,
            embedding_service,
            vector_db,
            file_service,
        ) = await get_setup_utils()

        async with session_maker() as db:
            result = await db.execute(
                update(ConversationMessage)
                .where(
                    ConversationMessage.raw_payload_expires_at.is_not(None),
                    ConversationMessage.raw_payload_expires_at < datetime.now(timezone.utc),
                )
                .values(raw_payload_json=None, raw_payload_expires_at=None)
            )
            await db.commit()
            cleaned_count = int(result.rowcount or 0)

        logger.info("Cleaned expired Telegram raw payloads: %s", cleaned_count)
        return {
            "status": "success",
            "cleaned_count": cleaned_count,
        }

    except Exception as e:
        logger.error(f"Failed to clean expired Telegram raw payloads: {str(e)}")
        raise

    finally:
        try:
            if db_engine:
                await db_engine.dispose()
        except Exception as e:
            logger.error(f"Error during telegram raw payload cleanup: {str(e)}")
