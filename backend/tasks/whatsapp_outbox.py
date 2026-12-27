import asyncio
import logging
from datetime import datetime, timedelta, timezone

import httpx

from backend.runtime_config import get_runtime_value

from sqlalchemy import and_, or_, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from backend.celery_app import celery_app
from backend.config import settings
from backend.database.models import Conversation, WhatsAppIntegration, ConversationMessage, WhatsAppCustomer
from backend.services.channel_formatter import format_for_whatsapp


logger = logging.getLogger(__name__)


@celery_app.task(
    bind=True,
    name="backend.tasks.whatsapp_outbox.deliver_pending_messages",
    queue="default",
)
def deliver_pending_messages(self):
    return asyncio.run(_deliver_pending_messages())


async def _deliver_pending_messages(test_db: AsyncSession | None = None) -> dict[str, object]:
    claimed_count = 0
    sent_count = 0
    failed_count = 0
    retried_count = 0
    recovered_count = 0
    uncertain_count = 0


    max_attempts = max(1, int(settings.whatsapp_outbox_max_delivery_attempts))
    claim_timeout_seconds = max(35, int(settings.whatsapp_outbox_claim_timeout_seconds))
    now = datetime.now(timezone.utc)
    stale_claim_cutoff = now - timedelta(seconds=claim_timeout_seconds)
    retry_base_seconds = max(1, int(settings.whatsapp_outbox_retry_base_seconds))
    retry_max_seconds = max(retry_base_seconds, int(settings.whatsapp_outbox_retry_max_seconds))

    db_engine = None
    if not test_db:
        db_engine = create_async_engine(
            settings.database_url,
            echo=False,
            pool_size=2,
            max_overflow=1,
            pool_pre_ping=True,
            pool_recycle=300,
        )
        session_maker = async_sessionmaker(
            db_engine,
            class_=AsyncSession,
            expire_on_commit=False,
            autocommit=False,
            autoflush=False,
        )

    try:
        from contextlib import asynccontextmanager

        @asynccontextmanager
        async def get_db():
            if test_db:
                yield test_db
            else:
                async with session_maker() as db:
                    yield db

        async with get_db() as db:
            stmt = (
                select(ConversationMessage)
                .where(
                    or_(
                        and_(
                            ConversationMessage.delivery_status == "pending",
                            ConversationMessage.delivery_attempts < max_attempts,
                            or_(
                                ConversationMessage.delivery_next_attempt_at.is_(None),
                                ConversationMessage.delivery_next_attempt_at <= now,
                            ),
                        ),
                        and_(
                            ConversationMessage.delivery_status.in_(("leased", "sending")),
                            or_(
                                ConversationMessage.delivery_claimed_at.is_(None),
                                ConversationMessage.delivery_claimed_at < stale_claim_cutoff,
                            ),
                        ),
                    ),
                    ConversationMessage.whatsapp_integration_id.is_not(None),
                )
                .order_by(ConversationMessage.created_at.asc())
                .limit(50)
                .with_for_update(skip_locked=True)
            )
            result = await db.execute(stmt)
            messages = list(result.scalars().all())

            if not messages:
                return {
                    "status": "success",
                    "claimed": 0,
                    "sent": 0,
                    "failed": 0,
                    "retried": 0,
                    "recovered": 0,
                    "uncertain": 0,
                }

            leased_ids = []
            for message in messages:
                if message.delivery_status == "sending":
                    # A provider may already have accepted the request before the worker stopped.
                    message.delivery_status = "uncertain"
                    message.delivery_claimed_at = None
                    message.delivery_next_attempt_at = None
                    uncertain_count += 1
                    continue
                if message.delivery_status == "leased":
                    recovered_count += 1
                message.delivery_status = "leased"
                message.delivery_claimed_at = now
                message.delivery_next_attempt_at = None
                leased_ids.append(message.id)
                claimed_count += 1
            await db.commit()

            for message_id in leased_ids:
                row = await db.execute(
                    select(ConversationMessage)
                    .where(ConversationMessage.id == message_id)
                    .with_for_update().execution_options(populate_existing=True)
                )
                message = row.scalar_one_or_none()
                if message is None or message.delivery_status != "leased" or message.delivery_claimed_at != now:
                    await db.rollback()
                    continue
                message_text = str(message.text or "").strip()
                if not message_text:
                    message.delivery_status = "failed"
                    message.delivery_claimed_at = None
                    message.delivery_next_attempt_at = None
                    failed_count += 1
                    await db.commit()
                    continue

                if message.whatsapp_integration_id is None or message.whatsapp_customer_id is None:
                    message.delivery_status = "failed"
                    message.delivery_claimed_at = None
                    message.delivery_next_attempt_at = None
                    failed_count += 1
                    await db.commit()
                    continue

                integration = await db.get(WhatsAppIntegration, int(message.whatsapp_integration_id))
                customer = await db.get(WhatsAppCustomer, int(message.whatsapp_customer_id))
                if getattr(integration, "security_paused", False) or getattr(integration, "status", None) in {"disconnected", "expired"}:
                    message.delivery_status = "pending"
                    message.delivery_claimed_at = None
                    message.delivery_next_attempt_at = datetime.now(timezone.utc) + timedelta(seconds=60)
                    await db.commit()
                    continue

                if integration is None or customer is None or not getattr(customer, "phone_number", None):
                    message.delivery_status = "failed"
                    message.delivery_claimed_at = None
                    message.delivery_next_attempt_at = None
                    failed_count += 1
                    await db.commit()
                    continue

                conversation_id = getattr(message, "conversation_id", None)
                conversation = await db.get(Conversation, conversation_id) if conversation_id else None
                if getattr(customer, "is_blocked", False) or getattr(conversation, "status", None) == "blocked":
                    message.delivery_status = "failed"
                    message.delivery_claimed_at = None
                    failed_count += 1
                    await db.commit()
                    continue

                phone_number = str(customer.phone_number or "").strip()
                if phone_number.endswith("@g.us") or "@broadcast" in phone_number or phone_number.endswith("@newsletter"):
                    logger.info("Skipping whatsapp outbox delivery to group/broadcast jid=%s", phone_number)
                    message.delivery_status = "failed"
                    message.delivery_claimed_at = None
                    message.delivery_next_attempt_at = None
                    failed_count += 1
                    await db.commit()
                    continue

                secret = settings.whatsapp_webhook_secret.strip()
                if not secret and settings.environment.strip().lower() == "production":
                    message.delivery_status = "pending"
                    message.delivery_claimed_at = None
                    message.delivery_next_attempt_at = datetime.now(timezone.utc) + timedelta(seconds=60)
                    await db.commit()
                    continue

                send_started_at = datetime.now(timezone.utc)
                message.delivery_status = "sending"
                message.delivery_claimed_at = send_started_at
                message.delivery_attempts = int(message.delivery_attempts or 0) + 1
                await db.commit()

                try:
                    bridge_url = str(get_runtime_value("whatsapp_bridge_url", settings.whatsapp_bridge_url)).rstrip("/")
                    headers = {"X-WhatsApp-Bridge-Secret": secret} if secret else {}
                    async with httpx.AsyncClient() as client:
                        response = await client.post(
                            f"{bridge_url}/api/sessions/{integration.session_id}/send",
                            json={
                                "jid": customer.phone_number if "@" in customer.phone_number else customer.phone_number + "@s.whatsapp.net",
                                "text": format_for_whatsapp(message_text),
                            },
                            headers=headers,
                            timeout=15.0,
                        )
                        response.raise_for_status()
                        result_payload = response.json()
                except (httpx.ConnectError, httpx.ConnectTimeout, httpx.PoolTimeout):
                    outcome, retry_after = "retry", 0
                except httpx.HTTPStatusError as exc:
                    code = exc.response.status_code
                    outcome = "retry" if code in {425, 429} else "failed" if code in {400, 401, 403, 404} else "uncertain"
                    retry_after = 0
                except Exception:
                    outcome, retry_after = "uncertain", 0
                else:
                    outcome, retry_after = "sent", 0
                row = await db.execute(
                    select(ConversationMessage)
                    .where(ConversationMessage.id == message_id)
                    .with_for_update().execution_options(populate_existing=True)
                )
                message = row.scalar_one_or_none()
                if message is None or message.delivery_status != "sending" or message.delivery_claimed_at != send_started_at:
                    await db.rollback()
                    continue

                if outcome != "sent":
                    message.delivery_claimed_at = None
                    message.delivery_next_attempt_at = None
                    if outcome == "uncertain":
                        message.delivery_status = "uncertain"
                        uncertain_count += 1
                    elif outcome == "retry" and message.delivery_attempts < max_attempts:
                        message.delivery_status = "pending"
                        delay = max(retry_after, min(retry_max_seconds, retry_base_seconds * (2 ** (message.delivery_attempts - 1))))
                        message.delivery_next_attempt_at = datetime.now(timezone.utc) + timedelta(seconds=delay)
                        retried_count += 1
                    else:
                        message.delivery_status = "failed"
                        failed_count += 1
                    await db.commit()
                    continue

                message.delivery_status = "sent"
                message.delivery_claimed_at = None
                message.delivery_next_attempt_at = None
                if hasattr(message, "delivered_at"):
                    setattr(message, "delivered_at", datetime.now(timezone.utc))
                whatsapp_message_id = result_payload.get("message_id") if isinstance(result_payload, dict) else None
                message.whatsapp_message_id = str(whatsapp_message_id) if whatsapp_message_id is not None else None
                sent_count += 1
                await db.commit()

        return {
            "status": "success",
            "claimed": claimed_count,
            "sent": sent_count,
            "failed": failed_count,
            "retried": retried_count,
            "recovered": recovered_count,
            "uncertain": uncertain_count,
        }
    finally:
        try:
            if db_engine is not None and hasattr(db_engine, "dispose") and callable(db_engine.dispose):
                await db_engine.dispose()
        except Exception as exc:
            logger.error("Error disposing whatsapp outbox DB engine: %s", str(exc))
