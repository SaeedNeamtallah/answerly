"""Recover reply intent from the committed inbox, even when Celery publish fails."""

import asyncio
import logging
from datetime import datetime, timedelta, timezone

from sqlalchemy import String, and_, literal_column, or_, select
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from backend.celery_app import celery_app
from backend.config import settings
from backend.database.models import BotIntegration, ConversationMessage, WhatsAppIntegration

logger = logging.getLogger(__name__)
MAX_REPLY_GENERATION_ATTEMPTS = 5


def metadata(message: ConversationMessage) -> dict:
    value = message.retrieval_metadata_json
    return dict(value) if isinstance(value, dict) else {}


def mark_generation(message: ConversationMessage, status: str, **details) -> None:
    message.retrieval_metadata_json = {
        **metadata(message), "reply_generation_status": status, **details,
    }


async def lock_reply_claim(db, message_id: int, claim: str) -> ConversationMessage | None:
    statement = (
        select(ConversationMessage).where(ConversationMessage.id == message_id)
        .with_for_update().execution_options(populate_existing=True)
    )
    message = (await db.execute(statement)).scalar_one_or_none()
    if message is not None:
        current = metadata(message)
        if current.get("reply_generation_status") == "processing" and current.get("reply_generation_started_at") == claim:
            return message
    return None


async def recover_pending_replies(db, publish, now: datetime) -> int:
    msg = ConversationMessage
    status = msg.retrieval_metadata_json.op("->>", return_type=String)(literal_column("'reply_generation_status'"))
    started = msg.retrieval_metadata_json.op("->>", return_type=String)(literal_column("'reply_generation_started_at'"))
    wakeup = msg.retrieval_metadata_json.op("->>", return_type=String)(literal_column("'reply_generation_wakeup_at'"))
    active_channels = []
    for integration, key, timeout, statuses in (
        (BotIntegration, msg.bot_integration_id, settings.telegram_reply_generation_claim_timeout_seconds, ("active", "error")),
        (WhatsAppIntegration, msg.whatsapp_integration_id, settings.whatsapp_reply_generation_claim_timeout_seconds, ("active", "connected", "error")),
    ):
        stale_before = (now - timedelta(seconds=max(1, timeout))).isoformat()
        active_channels.append(and_(
            select(integration.id).where(
                integration.id == key, integration.security_paused.is_(False), integration.status.in_(statuses),
            ).exists(),
            or_(status == "queued", started.is_(None), started < stale_before),
        ))

    statement = (
        select(msg).where(
            msg.sender_type == "customer",
            status.in_(("queued", "processing")),
            msg.created_at <= now - timedelta(seconds=10),
            or_(wakeup.is_(None), wakeup < (now - timedelta(seconds=60)).isoformat()),
            or_(*active_channels),
        )
        .order_by(wakeup.asc().nulls_first(), msg.id).limit(100).with_for_update(skip_locked=True)
    )
    messages = (await db.execute(statement)).scalars().all()
    jobs = [(item.id, item.whatsapp_integration_id is not None) for item in messages]
    for message in messages:
        message.retrieval_metadata_json = {
            **metadata(message), "reply_generation_wakeup_at": now.isoformat(),
        }
    await db.commit()

    dispatched = 0
    for message_id, is_whatsapp in jobs:
        try:
            publish(message_id, is_whatsapp)
            dispatched += 1
        except Exception:
            logger.warning("Could not publish recovered reply job %s", message_id)
    return dispatched


async def _recover() -> int:
    from backend.tasks.telegram_query import generate_bot_reply_task
    from backend.tasks.whatsapp_query import generate_whatsapp_reply_task

    def publish(message_id: int, is_whatsapp: bool) -> None:
        task = generate_whatsapp_reply_task if is_whatsapp else generate_bot_reply_task
        task.apply_async(args=(message_id,), retry=False)

    engine = create_async_engine(settings.database_url, pool_pre_ping=True)
    try:
        async with async_sessionmaker(engine, expire_on_commit=False)() as db:
            return await recover_pending_replies(db, publish, datetime.now(timezone.utc))
    finally:
        await engine.dispose()


@celery_app.task(name="backend.tasks.reply_recovery.recover", ignore_result=True)
def recover():
    return asyncio.run(_recover())
