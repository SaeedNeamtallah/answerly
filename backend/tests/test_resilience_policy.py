import asyncio
from datetime import datetime, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

import httpx
import pytest
from fastapi import HTTPException

from backend.database.models import (
    BotIntegration, Conversation, ConversationMessage, Project, TelegramCustomer,
    User, WhatsAppCustomer, WhatsAppIntegration,
)
from backend.providers.llm.exceptions import ProviderError, ProviderUnavailableError
from backend.security import auth
from backend.services import answer_service, generation_policy
from backend.services.conversation_service import ConversationConflict, ConversationService
from backend.services.knowledge_release_service import KnowledgeConflict, activate_release
from backend.tasks.reply_recovery import lock_reply_claim, recover_pending_replies
from sqlalchemy.exc import IntegrityError


@pytest.fixture(autouse=True)
def isolate_generation_policy(monkeypatch):
    monkeypatch.setattr(generation_policy, "_circuits", {})
    monkeypatch.setattr(answer_service, "_answer_cache", answer_service.OrderedDict())


@pytest.mark.asyncio
async def test_transient_generation_retries_then_uses_configured_fallback(monkeypatch):
    monkeypatch.setattr(generation_policy.settings, "llm_fallback_provider", "backup")
    monkeypatch.setattr(generation_policy.settings, "llm_circuit_threshold", 1)
    primary = SimpleNamespace(generate_text=AsyncMock(side_effect=ProviderUnavailableError()))
    fallback = SimpleNamespace(generate_text=AsyncMock(return_value="Grounded answer"))
    factory = Mock(side_effect={"primary": primary, "backup": fallback}.__getitem__)
    monkeypatch.setattr(generation_policy.LLMProviderFactory, "create_provider", factory)
    for _ in range(2):
        assert await generation_policy.generate_with_policy("primary", "primary", prompt="Question") == (
            "Grounded answer", "backup",
        )
    assert primary.generate_text.await_count == generation_policy.settings.llm_generation_attempts
    assert fallback.generate_text.await_count == 2


@pytest.mark.asyncio
async def test_generation_timeout_bounds_slow_provider(monkeypatch):
    monkeypatch.setattr(generation_policy.settings, "llm_generation_deadline_seconds", 0.05)
    monkeypatch.setattr(generation_policy.settings, "llm_attempt_timeout_seconds", 0.04)
    monkeypatch.setattr(generation_policy, "uniform", lambda *_: 0)

    async def slow_provider(**_request):
        await asyncio.sleep(2)

    provider = SimpleNamespace(generate_text=AsyncMock(side_effect=slow_provider))
    monkeypatch.setattr(generation_policy.LLMProviderFactory, "create_provider", lambda name: provider)
    with pytest.raises(ProviderUnavailableError):
        await asyncio.wait_for(generation_policy.generate_with_policy("primary", "primary", prompt="Question"), timeout=0.5)
    assert provider.generate_text.await_count == 1


@pytest.mark.asyncio
async def test_permanent_generation_error_does_not_retry(monkeypatch):
    request = httpx.Request("POST", "https://example.invalid")
    rejected = httpx.HTTPStatusError("invalid", request=request, response=httpx.Response(400))
    provider = SimpleNamespace(generate_text=AsyncMock(side_effect=rejected))
    monkeypatch.setattr(generation_policy.LLMProviderFactory, "create_provider", lambda name: provider)
    with pytest.raises(ProviderError):
        await generation_policy.generate_with_policy("primary", "primary", prompt="Question")
    assert provider.generate_text.await_count == 1


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("language", "question", "evidence", "expected"),
    [
        ("en", "When does support close?", "Customer support closes at 5pm.", "5pm"),
        ("ar", "متى يبدأ الدعم؟", "يبدأ الدعم الساعة التاسعة.", "التاسعة"),
    ],
)
async def test_grounded_citations_only_include_admitted_evidence(monkeypatch, language, question, evidence, expected):
    monkeypatch.setattr(answer_service.settings, "context_token_budget", 85)

    async def model(name, _default, **request):
        assert evidence in request["prompt"]
        assert "Excluded specification" not in request["prompt"]
        return expected, name

    monkeypatch.setattr(answer_service, "generate_with_policy", model)
    result = await answer_service.AnswerService().generate_answer(
        question,
        [
            {"asset_id": 1, "content": evidence, "metadata": {"document_name": "Policy", "chunk_index": 0}},
            {"asset_id": 2, "content": "x" * 1000, "metadata": {"document_name": "Excluded specification", "chunk_index": 0}},
        ],
        language=language,
    )
    assert result["answer"] == expected
    assert result["context_used"] == 1
    assert [source["asset_id"] for source in result["sources"]] == [1]


@pytest.mark.asyncio
async def test_empty_context_abstains_without_calling_model(monkeypatch):
    generate = AsyncMock()
    monkeypatch.setattr(answer_service, "generate_with_policy", generate)
    result = await answer_service.AnswerService().generate_answer("Unknown detail?", [], language="en")
    assert result["context_used"] == 0
    assert result["sources"] == []
    generate.assert_not_called()


@pytest.mark.asyncio
async def test_answer_cache_isolated_by_tenant_and_actual_context(monkeypatch):
    monkeypatch.setattr(answer_service.settings, "answer_cache_ttl_seconds", 60)
    monkeypatch.setattr(answer_service.settings, "llm_economy_provider", "economy")
    generate = AsyncMock(return_value=("Answer", "economy"))
    monkeypatch.setattr(answer_service, "generate_with_policy", generate)
    service = answer_service.AnswerService()

    async def ask(owner, content):
        return await service.generate_answer(
            "Opening hours?", [{"asset_id": 1, "content": content}], language="en", owner_id=owner, project_id=1,
        )

    await ask(1, "9am")
    await ask(1, "9am")
    assert generate.await_count == 1
    await ask(2, "9am")
    await ask(1, "10am")
    assert generate.await_count == 3


@pytest.mark.asyncio
async def test_recovery_commits_before_publishing_and_tolerates_broker_failure():
    message = ConversationMessage(id=12, whatsapp_integration_id=2, retrieval_metadata_json={"reply_generation_status": "queued"})
    db = SimpleNamespace(
        execute=AsyncMock(return_value=SimpleNamespace(scalars=lambda: SimpleNamespace(all=lambda: [message]))),
        commit=AsyncMock(),
    )

    def offline_broker(message_id, is_whatsapp):
        db.commit.assert_awaited_once()
        assert (message_id, is_whatsapp) == (12, True)
        raise ConnectionError

    now = datetime.now(timezone.utc)
    assert await recover_pending_replies(db, offline_broker, now) == 0
    assert message.retrieval_metadata_json["reply_generation_status"] == "queued"
    assert message.retrieval_metadata_json["reply_generation_wakeup_at"] == now.isoformat()


@pytest.mark.asyncio
async def test_expired_reply_claim_cannot_finalize_with_an_old_fence():
    message = ConversationMessage(id=12, retrieval_metadata_json={
        "reply_generation_status": "processing", "reply_generation_started_at": "new",
    })
    db = SimpleNamespace(execute=AsyncMock(return_value=SimpleNamespace(scalar_one_or_none=lambda: message)))
    assert await lock_reply_claim(db, 12, "old") is None
    assert await lock_reply_claim(db, 12, "new") is message


@pytest.mark.asyncio
async def test_review_draft_only_queues_after_approval(monkeypatch):
    message = ConversationMessage(id=12, delivery_status="review")
    db = SimpleNamespace(scalar=AsyncMock(return_value=message), commit=AsyncMock(), refresh=AsyncMock())
    service = ConversationService()
    monkeypatch.setattr(service, "_wake_outbox", lambda _is_wa: None)
    with pytest.raises(ConversationConflict):
        await service.resolve_message(db, owner_id=1, conversation_id=2, message_id=12, action="confirm_sent")
    db.commit.assert_not_called()
    assert message.delivery_status == "review"
    await service.resolve_message(db, owner_id=1, conversation_id=2, message_id=12, action="approve")
    assert message.delivery_status == "pending"
    db.commit.assert_awaited_once()


@pytest.mark.asyncio
async def test_revoked_legacy_jwt_is_rejected_before_role_sync():
    current = User(username="reviewer", session_version=2)
    fake_db = SimpleNamespace(execute=AsyncMock(return_value=SimpleNamespace(scalar_one_or_none=lambda: current)))
    token = auth._decode_access_token(auth.create_access_token("reviewer"))
    with pytest.raises(HTTPException) as rejected:
        await auth._get_user_for_token_subject(db=fake_db, request=None, token_user=token)
    assert rejected.value.status_code == 401


@pytest.mark.asyncio
async def test_conflicting_or_incomplete_release_preserves_active_pointer():
    project = Project(id=1, owner_id=2, active_knowledge_release_id=42)
    db = SimpleNamespace(
        scalars=AsyncMock(return_value=SimpleNamespace(all=lambda: [1])),
        commit=AsyncMock(),
    )
    with pytest.raises(KnowledgeConflict):
        await activate_release(db, project, 31, asset_ids=[1])
    db.scalars.assert_not_called()
    with pytest.raises(KnowledgeConflict):
        await activate_release(db, project, 42, asset_ids=[1, 2])
    assert project.active_knowledge_release_id == 42
    db.commit.assert_not_called()


@pytest.mark.asyncio
async def test_upsert_customer_preserves_existing_profile_on_empty_or_null_values():
    service = ConversationService()
    wa_integration = WhatsAppIntegration(id=2, owner_id=1)
    wa_customer = WhatsAppCustomer(id=7, owner_id=1, whatsapp_integration_id=2, phone_number="123", name="Saved Name")
    wa_db = SimpleNamespace(
        execute=AsyncMock(return_value=SimpleNamespace(scalar_one_or_none=lambda: wa_customer)),
        add=Mock(),
        flush=AsyncMock(),
    )
    await service.get_or_create_whatsapp_customer(wa_db, integration=wa_integration, phone_number="123", name="")
    assert wa_customer.name == "Saved Name"
    await service.get_or_create_whatsapp_customer(wa_db, integration=wa_integration, phone_number="123", name="   ")
    assert wa_customer.name == "Saved Name"

    tg_integration = BotIntegration(id=3, owner_id=1)
    tg_customer = TelegramCustomer(
        id=8, owner_id=1, bot_integration_id=3, chat_id="555",
        username="old_user", first_name="Alice", last_name="Smith", language_code="en",
    )
    tg_db = SimpleNamespace(
        execute=AsyncMock(return_value=SimpleNamespace(scalar_one_or_none=lambda: tg_customer)),
        add=Mock(),
        flush=AsyncMock(),
    )
    await service.get_or_create_customer(
        tg_db,
        integration=tg_integration,
        chat_id="555",
        telegram_user={"username": "", "first_name": None, "last_name": "Jones"},
    )
    assert tg_customer.username == "old_user"
    assert tg_customer.first_name == "Alice"
    assert tg_customer.last_name == "Jones"


@pytest.mark.asyncio
async def test_save_message_integrity_error_recovers_without_reading_expired_attrs():
    service = ConversationService()
    existing = ConversationMessage(id=77, text="hello")

    class _StrictExpiredRef:
        def __init__(self, **attrs):
            self._attrs = attrs
            self._expired = False

        def __getattr__(self, item):
            if self._expired:
                raise RuntimeError("MissingGreenlet: expired attribute accessed after rollback")
            return self._attrs[item]

    integration = _StrictExpiredRef(id=2, owner_id=1)
    customer = _StrictExpiredRef(id=7)
    conversation = _StrictExpiredRef(id=9, telegram_customer_id=7, whatsapp_customer_id=7, last_message_at=None, last_error=None)

    class _RollbackExpiringDb:
        def __init__(self):
            self.calls = 0

        def add(self, _obj):
            pass

        async def execute(self, _stmt):
            self.calls += 1
            if self.calls == 1:
                return SimpleNamespace(scalar_one_or_none=lambda: None)
            return SimpleNamespace(scalar_one_or_none=lambda: existing)

        async def flush(self):
            raise IntegrityError("dup", {}, Exception("dup"))

        async def rollback(self):
            integration._expired = True
            customer._expired = True
            conversation._expired = True

    msg, created = await service.save_whatsapp_message(
        _RollbackExpiringDb(),
        integration=integration,
        conversation=conversation,
        customer=customer,
        sender_type="customer",
        text="hello",
        whatsapp_message_id="dup-id",
    )
    assert msg is existing
    assert created is False


@pytest.mark.asyncio
async def test_manual_reply_and_approve_wake_outbox(monkeypatch):
    from backend.tasks import telegram_outbox, whatsapp_outbox

    wa_wake = Mock()
    tg_wake = Mock()
    monkeypatch.setattr(whatsapp_outbox.deliver_pending_messages, "apply_async", wa_wake)
    monkeypatch.setattr(telegram_outbox.deliver_pending_messages, "apply_async", tg_wake)

    service = ConversationService()
    integration = WhatsAppIntegration(id=2, owner_id=1, status="connected")
    customer = WhatsAppCustomer(id=7, owner_id=1, whatsapp_integration_id=2, phone_number="123")
    conversation = Conversation(
        id=9, owner_id=1, channel="whatsapp", whatsapp_integration_id=2, whatsapp_customer_id=7,
    )
    db = SimpleNamespace(
        get=AsyncMock(side_effect=lambda model, _id: integration if model is WhatsAppIntegration else customer),
        commit=AsyncMock(),
        refresh=AsyncMock(),
    )
    monkeypatch.setattr(service, "get_conversation", AsyncMock(return_value=conversation))
    saved = ConversationMessage(id=55, conversation_id=9, owner_id=1, whatsapp_integration_id=2, delivery_status="pending")
    monkeypatch.setattr(service, "save_whatsapp_message", AsyncMock(return_value=(saved, True)))

    await service.manual_reply(db, owner_id=1, conversation_id=9, agent_user_id=3, text="Hi")
    wa_wake.assert_called_once_with(retry=False, retry_policy={"max_retries": 0}, ignore_result=True)

    tg_draft = ConversationMessage(id=56, conversation_id=10, owner_id=1, bot_integration_id=4, delivery_status="review")
    approve_db = SimpleNamespace(scalar=AsyncMock(return_value=tg_draft), commit=AsyncMock(), refresh=AsyncMock())
    await service.resolve_message(approve_db, owner_id=1, conversation_id=10, message_id=56, action="approve")
    tg_wake.assert_called_once_with(retry=False, retry_policy={"max_retries": 0}, ignore_result=True)


@pytest.mark.asyncio
async def test_reply_claim_respects_max_generation_attempts():
    from backend.tasks import telegram_query, whatsapp_query

    msg_ok = ConversationMessage(
        id=21, sender_type="customer", bot_integration_id=1,
        retrieval_metadata_json={"reply_generation_status": "queued", "reply_generation_attempts": 1},
    )
    db_ok = SimpleNamespace(
        execute=AsyncMock(return_value=SimpleNamespace(scalar_one_or_none=lambda: msg_ok)),
        add=Mock(),
        commit=AsyncMock(),
    )
    claimed = await telegram_query._claim_customer_message(db_ok, 21)
    assert claimed is msg_ok
    assert msg_ok.retrieval_metadata_json["reply_generation_attempts"] == 2

    msg_max = ConversationMessage(
        id=22, sender_type="customer", whatsapp_integration_id=1,
        retrieval_metadata_json={"reply_generation_status": "queued", "reply_generation_attempts": 5},
    )
    db_max = SimpleNamespace(
        execute=AsyncMock(return_value=SimpleNamespace(scalar_one_or_none=lambda: msg_max)),
        add=Mock(),
        commit=AsyncMock(),
    )
    assert await whatsapp_query._claim_customer_message(db_max, 22) is None
    assert msg_max.retrieval_metadata_json["reply_generation_status"] == "failed"
    assert msg_max.retrieval_metadata_json["reply_generation_error"] == "max_attempts_exceeded"
    db_max.commit.assert_awaited_once()


@pytest.mark.asyncio
async def test_reply_worker_uses_separate_query_session_and_falls_back_on_unexpected_error(monkeypatch):
    from backend.tasks import telegram_outbox, telegram_query

    integration = BotIntegration(
        id=1, owner_id=2, project_id=3, status="active",
        security_paused=False, review_required=False, human_handoff_enabled=False,
    )
    customer = TelegramCustomer(id=10, owner_id=2, bot_integration_id=1, chat_id="100", is_blocked=False)
    conversation = Conversation(id=20, owner_id=2, bot_integration_id=1, telegram_customer_id=10, status="open")
    customer_msg = ConversationMessage(
        id=30, owner_id=2, bot_integration_id=1, conversation_id=20, telegram_customer_id=10,
        sender_type="customer", text="Help",
        retrieval_metadata_json={"reply_generation_status": "queued"},
    )

    outer_db = SimpleNamespace(
        execute=AsyncMock(return_value=SimpleNamespace(scalar_one_or_none=lambda: customer_msg)),
        get=AsyncMock(side_effect=lambda model, _id: (
            integration if model is BotIntegration
            else conversation if model is Conversation
            else customer
        )),
        add=Mock(),
        commit=AsyncMock(),
        refresh=AsyncMock(),
        rollback=AsyncMock(),
    )
    query_db = SimpleNamespace(rollback=AsyncMock())

    class _SessionCtx:
        def __init__(self, session):
            self.session = session

        async def __aenter__(self):
            return self.session

        async def __aexit__(self, *_args):
            return False

    sessions = [_SessionCtx(outer_db), _SessionCtx(query_db)]
    monkeypatch.setattr(telegram_query, "create_async_engine", lambda *a, **k: SimpleNamespace(dispose=AsyncMock()))
    monkeypatch.setattr(telegram_query, "async_sessionmaker", lambda *a, **k: (lambda: sessions.pop(0)))
    monkeypatch.setattr(telegram_outbox.deliver_pending_messages, "apply_async", Mock())
    monkeypatch.setattr(telegram_outbox.deliver_pending_messages, "delay", Mock())

    save_failure = AsyncMock()
    monkeypatch.setattr(telegram_query, "_save_failure_reply", save_failure)

    async def boom(db, **_kwargs):
        assert db is query_db
        raise RuntimeError("boom")

    monkeypatch.setattr(telegram_query, "CustomerBotQueryService", lambda: SimpleNamespace(answer=boom))

    result = await telegram_query._generate_bot_reply(30)
    assert result == {"status": "fallback", "customer_message_id": 30}
    save_failure.assert_awaited_once()


@pytest.mark.asyncio
async def test_half_open_probe_stays_open_on_permanent_error(monkeypatch):
    generation_policy._circuits["primary"] = generation_policy.Circuit(failures=3, open_until=0.001)
    request = httpx.Request("POST", "https://example.invalid")
    rejected = httpx.HTTPStatusError("invalid", request=request, response=httpx.Response(400))
    provider = SimpleNamespace(generate_text=AsyncMock(side_effect=rejected))
    monkeypatch.setattr(generation_policy.LLMProviderFactory, "create_provider", lambda _name: provider)

    with pytest.raises(ProviderError):
        await generation_policy.generate_with_policy("primary", "primary", prompt="Question")

    circuit = generation_policy._circuits["primary"]
    assert circuit.probe is False
    assert circuit.failures >= 3
    assert circuit.open_until > generation_policy.monotonic()


@pytest.mark.asyncio
async def test_half_open_probe_does_not_close_when_deadline_already_expired(monkeypatch):
    monkeypatch.setattr(generation_policy.settings, "llm_fallback_provider", "backup")
    monkeypatch.setattr(generation_policy.settings, "llm_generation_deadline_seconds", 0.03)
    monkeypatch.setattr(generation_policy.settings, "llm_attempt_timeout_seconds", 0.03)
    monkeypatch.setattr(generation_policy.settings, "llm_generation_attempts", 1)
    generation_policy._circuits["backup"] = generation_policy.Circuit(failures=3, open_until=0.001)

    async def slow_primary(**_request):
        await asyncio.sleep(0.1)

    primary = SimpleNamespace(generate_text=AsyncMock(side_effect=slow_primary))
    backup = SimpleNamespace(generate_text=AsyncMock(return_value="should not run"))
    monkeypatch.setattr(
        generation_policy.LLMProviderFactory,
        "create_provider",
        lambda name: primary if name == "primary" else backup,
    )

    with pytest.raises(ProviderUnavailableError):
        await generation_policy.generate_with_policy("primary", "primary", prompt="Question")

    backup.generate_text.assert_not_awaited()
    circuit = generation_policy._circuits["backup"]
    assert circuit.probe is False
    assert circuit.failures == 3
    assert circuit.open_until == 0.001


@pytest.mark.asyncio
async def test_openai_compat_empty_choices_treated_as_transient_and_falls_back(monkeypatch):
    from backend.providers.llm.openai_compat_provider import OpenAICompatProvider

    monkeypatch.setattr(generation_policy.settings, "llm_fallback_provider", "backup")
    monkeypatch.setattr(generation_policy.settings, "llm_generation_attempts", 2)
    monkeypatch.setattr(generation_policy, "uniform", lambda *_: 0)

    empty_resp = httpx.Response(
        200,
        json={"choices": []},
        request=httpx.Request("POST", "https://example.invalid/chat/completions"),
    )
    class _FakeClient:
        def __init__(self, **_kw):
            pass

        async def __aenter__(self):
            return SimpleNamespace(post=AsyncMock(return_value=empty_resp))

        async def __aexit__(self, *_args):
            return False

    monkeypatch.setattr("backend.providers.llm.openai_compat_provider.httpx.AsyncClient", _FakeClient)

    primary = OpenAICompatProvider("k", "https://example.invalid", "m", "openrouter")
    backup = SimpleNamespace(generate_text=AsyncMock(return_value="Fallback OK"))
    monkeypatch.setattr(
        generation_policy.LLMProviderFactory,
        "create_provider",
        lambda name: primary if name == "primary" else backup,
    )

    answer, used = await generation_policy.generate_with_policy("primary", "primary", prompt="Question")
    assert (answer, used) == ("Fallback OK", "backup")


@pytest.mark.asyncio
async def test_index_project_rejects_reset_when_knowledge_release_is_active(monkeypatch):
    from backend.routes import projects as project_routes

    project = Project(id=12, owner_id=4, name="KB", active_knowledge_release_id=9)
    controller = SimpleNamespace(get_project=AsyncMock(return_value=project))
    apply_async = Mock(return_value=SimpleNamespace(id="task-1"))
    monkeypatch.setattr(project_routes.index_project_task, "apply_async", apply_async)
    monkeypatch.setattr(project_routes, "record_task_owner", AsyncMock())

    with pytest.raises(HTTPException) as exc:
        await project_routes.index_project(
            project_id=12,
            payload=project_routes.ProjectIndexRequest(do_reset=True),
            current_user=User(id=4, username="owner"),
            db=SimpleNamespace(),
            project_controller=controller,
        )

    assert exc.value.status_code == 409
    apply_async.assert_not_called()
