import asyncio
import logging
from datetime import datetime, timedelta, timezone

from sqlalchemy import and_, or_, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from backend.celery_app import celery_app
from backend.config import settings
from backend.database.models import BotIntegration, ConversationMessage, TelegramCustomer
from backend.services.channel_formatter import format_for_telegram_html
from backend.services.telegram_api_service import TelegramAPIError, TelegramAPIService
from backend.services.token_crypto_service import TokenCryptoService

logger = logging.getLogger(__name__)


@celery_app.task(
    bind=True,
    name="backend.tasks.telegram_outbox.deliver_pending_messages",
    queue="default",
)
def deliver_pending_messages(self):
    return asyncio.run(_deliver_pending_messages())


async def _deliver_pending_messages() -> dict[str, object]:
    claimed_count = 0
    sent_count = 0
    failed_count = 0
    retried_count = 0
    recovered_count = 0
    uncertain_count = 0

    crypto_service = TokenCryptoService()
    telegram_api = TelegramAPIService()
    max_attempts = max(1, int(settings.telegram_outbox_max_delivery_attempts))
    claim_timeout_seconds = max(35, int(settings.telegram_outbox_claim_timeout_seconds))
    now = datetime.now(timezone.utc)
    stale_claim_cutoff = now - timedelta(seconds=claim_timeout_seconds)
    retry_base_seconds = max(1, int(settings.telegram_outbox_retry_base_seconds))
    retry_max_seconds = max(retry_base_seconds, int(settings.telegram_outbox_retry_max_seconds))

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
        async with session_maker() as db:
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
                    ConversationMessage.bot_integration_id.is_not(None),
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

                if message.bot_integration_id is None or message.telegram_customer_id is None:
                    message.delivery_status = "failed"
                    message.delivery_claimed_at = None
                    message.delivery_next_attempt_at = None
                    failed_count += 1
                    await db.commit()
                    continue

                integration = await db.get(BotIntegration, int(message.bot_integration_id))
                customer = await db.get(TelegramCustomer, int(message.telegram_customer_id))
                if getattr(integration, "security_paused", False) or getattr(integration, "status", None) in {"disabled", "deleted"}:
                    message.delivery_status = "pending"
                    message.delivery_claimed_at = None
                    message.delivery_next_attempt_at = datetime.now(timezone.utc) + timedelta(seconds=60)
                    await db.commit()
                    continue

                if integration is None or customer is None or getattr(customer, "is_blocked", False) or not getattr(customer, "chat_id", None):
                    message.delivery_status = "failed"
                    message.delivery_claimed_at = None
                    message.delivery_next_attempt_at = None
                    failed_count += 1
                    await db.commit()
                    continue

                if str(customer.chat_id or "").startswith("-"):
                    logger.info("Skipping telegram outbox delivery to group chat_id=%s", customer.chat_id)
                    message.delivery_status = "failed"
                    message.delivery_claimed_at = None
                    message.delivery_next_attempt_at = None
                    failed_count += 1
                    await db.commit()
                    continue

                try:
                    token = crypto_service.decrypt_token(integration.token_encrypted)
                except Exception:
                    message.delivery_status = "failed"
                    message.delivery_claimed_at = None
                    message.delivery_next_attempt_at = None
                    failed_count += 1
                    await db.commit()
                    continue

                send_started_at = datetime.now(timezone.utc)
                message.delivery_status = "sending"
                message.delivery_claimed_at = send_started_at
                message.delivery_attempts = int(message.delivery_attempts or 0) + 1
                await db.commit()

                try:
                    formatted_text = format_for_telegram_html(message_text)
                    result_payload = await telegram_api.send_message(token, customer.chat_id, formatted_text, parse_mode="HTML")
                except TelegramAPIError as exc:
                    outcome, retry_after = exc.disposition, exc.retry_after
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
                telegram_message_id = result_payload.get("message_id") if isinstance(result_payload, dict) else None
                message.telegram_message_id = str(telegram_message_id) if telegram_message_id is not None else None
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
            logger.error("Error disposing telegram outbox DB engine: %s", str(exc))
