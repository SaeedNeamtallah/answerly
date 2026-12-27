import asyncio
import logging
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from backend.celery_app import celery_app
from backend.config import settings
from backend.controllers.query_controller import QueryInfrastructureError
from backend.database.models import WhatsAppIntegration, Conversation, ConversationMessage, WhatsAppCustomer
from backend.monitoring.metrics import TELEGRAM_WEBHOOK_FAILURES_TOTAL as WHATSAPP_WEBHOOK_FAILURES_TOTAL
from backend.services.conversation_service import ConversationService
from backend.services.channel_formatter import format_for_whatsapp
from backend.services.customer_bot_query_service import CustomerBotQueryService
from backend.tasks.reply_recovery import (
    MAX_REPLY_GENERATION_ATTEMPTS,
    lock_reply_claim,
    mark_generation as _mark_generation_status,
    metadata as _metadata,
)

logger = logging.getLogger(__name__)


def _now() -> datetime:
    return datetime.now(timezone.utc)



import re

def _detect_language(query_text: str, customer: WhatsAppCustomer | None) -> str:
    # If the text has Arabic characters, it is Arabic
    if re.search(r"[\u0600-\u06FF]", query_text):
        return "ar"
    # If the text has English characters, it is English
    if re.search(r"[a-zA-Z]", query_text):
        return "en"
    # Default fallback
    return "ar"


async def _claim_customer_message(db: AsyncSession, customer_message_id: int) -> ConversationMessage | None:
    result = await db.execute(
        select(ConversationMessage)
        .where(ConversationMessage.id == int(customer_message_id), ConversationMessage.whatsapp_integration_id.is_not(None))
        .with_for_update()
    )
    message = result.scalar_one_or_none()
    if message is None or str(message.sender_type) != "customer":
        return None

    metadata = _metadata(message)
    status = str(metadata.get("reply_generation_status") or "").lower()
    if status not in {"queued", "processing"}:
        return None

    if status == "processing":
        started_raw = metadata.get("reply_generation_started_at")
        try:
            started_at = datetime.fromisoformat(str(started_raw))
        except Exception:
            started_at = None
        if started_at is not None and started_at.tzinfo is None:
            started_at = started_at.replace(tzinfo=timezone.utc)
        timeout = timedelta(seconds=max(1, int(settings.whatsapp_reply_generation_claim_timeout_seconds)))
        if started_at is not None and started_at > (_now() - timeout):
            return None

    attempts = int(metadata.get("reply_generation_attempts") or 0)
    if attempts >= MAX_REPLY_GENERATION_ATTEMPTS:
        _mark_generation_status(
            message,
            "failed",
            reply_generation_finished_at=_now().isoformat(),
            reply_generation_error="max_attempts_exceeded",
        )
        db.add(message)
        await db.commit()
        return None

    _mark_generation_status(
        message,
        "processing",
        reply_generation_started_at=_now().isoformat(),
        reply_generation_attempts=attempts + 1,
    )
    db.add(message)
    await db.commit()
    return message


async def _save_failure_reply(
    db: AsyncSession,
    *,
    integration: WhatsAppIntegration,
    conversation: Conversation,
    customer: WhatsAppCustomer,
    customer_message: ConversationMessage,
    fallback: str,
    error: str,
) -> None:
    conversation_service = ConversationService()
    conversation.last_error = error
    if integration.human_handoff_enabled or integration.review_required:
        conversation.needs_human = True
        conversation.status = "escalated"
    db.add(conversation)

    reply_metadata = {"reply_to_customer_message_id": int(customer_message.id)}
    await conversation_service.save_whatsapp_message(
        db,
        integration=integration,
        conversation=conversation,
        customer=customer,
        sender_type="error",
        text=error,
        delivery_status="none",
        retrieval_metadata=reply_metadata,
    )
    await conversation_service.save_whatsapp_message(
        db,
        integration=integration,
        conversation=conversation,
        customer=customer,
        sender_type="bot",
        text=format_for_whatsapp(fallback),
        whatsapp_message_id=None,
        delivery_status="review" if integration.review_required else "pending",
        retrieval_metadata={**reply_metadata, "fallback": True},
    )
    _mark_generation_status(
        customer_message,
        "done",
        reply_generation_finished_at=_now().isoformat(),
        reply_generation_error=error,
    )
    db.add(customer_message)
    await db.commit()
    try:
        from backend.tasks.whatsapp_outbox import deliver_pending_messages
        deliver_pending_messages.apply_async(retry=False, retry_policy={"max_retries": 0}, ignore_result=True)
    except Exception as exc:
        logger.warning("Could not trigger immediate WhatsApp outbox delivery: %s", exc)


async def _generate_whatsapp_reply(customer_message_id: int) -> dict[str, object]:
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
            customer_message = await _claim_customer_message(db, int(customer_message_id))
            if customer_message is None:
                return {"status": "skipped", "customer_message_id": int(customer_message_id)}

            claim = _metadata(customer_message)["reply_generation_started_at"]
            integration = await db.get(WhatsAppIntegration, int(customer_message.whatsapp_integration_id))
            conversation = await db.get(Conversation, int(customer_message.conversation_id))
            customer = await db.get(WhatsAppCustomer, int(customer_message.whatsapp_customer_id or 0))
            if integration is None or conversation is None or customer is None:
                if await lock_reply_claim(db, customer_message_id, claim) is None:
                    return {"status": "superseded"}
                _mark_generation_status(
                    customer_message,
                    "done",
                    reply_generation_finished_at=_now().isoformat(),
                    reply_generation_error="Conversation context is unavailable",
                )
                db.add(customer_message)
                await db.commit()
                return {"status": "failed", "reason": "missing_context", "customer_message_id": int(customer_message_id)}

            if integration.security_paused or integration.status not in {"active", "connected", "error"}:
                if await lock_reply_claim(db, customer_message_id, claim) is None:
                    return {"status": "superseded"}
                _mark_generation_status(customer_message, "queued")
                await db.commit()
                return {"status": "paused"}

            if customer.is_blocked or conversation.status == "blocked":
                if await lock_reply_claim(db, customer_message_id, claim) is None:
                    return {"status": "superseded"}
                _mark_generation_status(customer_message, "done")
                await db.commit()
                return {"status": "blocked"}

            customer_phone = str(getattr(customer, "phone_number", "") or "")
            if customer_phone.endswith("@g.us") or "@broadcast" in customer_phone or customer_phone.endswith("@newsletter"):
                if await lock_reply_claim(db, customer_message_id, claim) is None:
                    return {"status": "superseded"}
                _mark_generation_status(
                    customer_message,
                    "done",
                    reply_generation_finished_at=_now().isoformat(),
                    reply_generation_error="group_messages_disabled",
                )
                db.add(customer_message)
                await db.commit()
                return {"status": "skipped", "reason": "group_messages_disabled", "customer_message_id": int(customer_message_id)}

            query_service = CustomerBotQueryService()
            conversation_service = ConversationService()
            reply_metadata = {"reply_to_customer_message_id": int(customer_message.id)}
            query_text = str(customer_message.text or "")
            language = _detect_language(query_text, customer)
            await db.commit()

            failure_error = "Query service unavailable"
            try:
                async with session_maker() as query_db:
                    answer_result = await query_service.answer(
                        query_db,
                        integration=integration,
                        query=query_text,
                        language=language,
                    )
            except QueryInfrastructureError:
                WHATSAPP_WEBHOOK_FAILURES_TOTAL.labels(reason="query_infrastructure").inc()
                answer_result = None
            except Exception:
                logger.exception("WhatsApp reply generation failed")
                WHATSAPP_WEBHOOK_FAILURES_TOTAL.labels(reason="processing").inc()
                failure_error = "WhatsApp reply generation failed"
                answer_result = None

            locked_msg = await lock_reply_claim(db, customer_message_id, claim)
            if locked_msg is None:
                return {"status": "superseded"}
            customer_message = locked_msg
            await db.refresh(integration)
            await db.refresh(conversation)
            await db.refresh(customer)
            if integration.security_paused or integration.status not in {"active", "connected", "error"}:
                _mark_generation_status(customer_message, "queued")
                await db.commit()
                return {"status": "paused"}
            if customer.is_blocked or conversation.status == "blocked":
                _mark_generation_status(customer_message, "done")
                await db.commit()
                return {"status": "blocked"}

            if answer_result is None:
                fallback = integration.fallback_message or "Support is temporarily unavailable. Please try again later."
                await _save_failure_reply(
                    db, integration=integration, conversation=conversation, customer=customer,
                    customer_message=customer_message, fallback=fallback, error=failure_error,
                )
                return {"status": "fallback", "customer_message_id": customer_message_id}

            if integration.review_required:
                conversation.needs_human = True
                conversation.status = "escalated"
            reply_text = str(answer_result.get("customer_answer") or "").strip()
            if int(answer_result.get("context_used") or 0) <= 0 and integration.human_handoff_enabled:
                conversation.needs_human = True
                conversation.status = "escalated"
                if integration.fallback_message:
                    reply_text = integration.fallback_message

            if not reply_text:
                reply_text = integration.fallback_message or "Support is temporarily unavailable. Please try again later."

            reply_text = format_for_whatsapp(reply_text)

            await conversation_service.save_whatsapp_message(
                db,
                integration=integration,
                conversation=conversation,
                customer=customer,
                sender_type="bot",
                text=reply_text,
                whatsapp_message_id=None,
                delivery_status="review" if integration.review_required else "pending",
                answer_sources=answer_result.get("internal_sources") or [],
                retrieval_metadata={
                    **reply_metadata,
                    "context_used": answer_result.get("context_used"),
                },
            )
            _mark_generation_status(
                customer_message,
                "done",
                reply_generation_finished_at=_now().isoformat(),
            )
            db.add(customer_message)
            await db.commit()

            try:
                from backend.tasks.whatsapp_outbox import deliver_pending_messages
                deliver_pending_messages.apply_async(retry=False, retry_policy={"max_retries": 0}, ignore_result=True)
            except Exception as exc:
                logger.warning("Could not trigger immediate WhatsApp outbox delivery: %s", exc)

            return {"status": "success", "customer_message_id": int(customer_message.id)}
    finally:
        await db_engine.dispose()


@celery_app.task(
    bind=True,
    name="backend.tasks.whatsapp_query.generate_whatsapp_reply",
    queue="default",
)
def generate_whatsapp_reply_task(self, customer_message_id: int):
    return asyncio.run(_generate_whatsapp_reply(int(customer_message_id)))
