# AGENTS.md

## Purpose

This is the working map for agents in this repository. Read it before broad exploration, keep it short, and update it whenever code structure, runtime behavior, security boundaries, or frontend entrypoints change.

Primary goal: save tokens by searching first, using the code-review graph for structure, and recording durable repo knowledge here instead of rediscovering it every turn.

Last refreshed: 2026-12-03 after frontend route consolidation (25 routes), unified `/bots` channels hub, and auth/shell hardening.

## Workflow

1. Start with targeted search, not broad file dumps.
2. Read this file before opening many files.
3. Prefer `rg`, `rg --files`, and narrow reads around matched lines.
4. Trace requests by layer: `route -> controller -> service -> provider/db/task`.
5. Prefer code and config over README/spec summaries when they disagree.
6. Before structural edits, refresh or query code-review-graph.
7. When adding, removing, or renaming a route, service, task, provider, major component, runtime flag, or auth rule, update this file in the same task.
8. Remove stale entries instead of only appending.
9. Keep the Repository Map in this file synchronized with actual disk structure whenever files or directories are added, moved, or deleted.

## Fast Search Playbook

- Entry points:
  - `backend/main.py`
  - `backend/routes/*.py`
  - `backend/celery_app.py`
  - `telegram_bot/bot.py`
  - `frontend-next/src/app/*`
  - `frontend-next/src/lib/api/*`
- Classes/functions:
  - `rg -n "^(class|def|async def) " backend telegram_bot`
- Backend route registration:
  - `rg -n "include_router|@router" backend/main.py backend/routes`
- Auth and ownership:
  - `rg -n "get_current_db_user|require_platform_owner_access|owner_id|UserRole|UserAccountStatus" backend`
- Retrieval/indexing:
  - `rg -n "search_similar_chunks|generate_answer|add_vectors|delete_vectors|create_provider" backend`
- Celery/outbox:
  - `rg -n "process_document_task|index_project_task|process_and_index_workflow|deliver_pending_messages|celery_task_executions" backend`
- Frontend API bindings:
  - `rg -n "apiRequest|queryKeys|useQuery|useMutation|localStorage|Authorization" frontend-next/src`
- Runtime flags/config:
  - `rg -n "get_runtime_value|settings\\.|ENVIRONMENT|CONTEXT_TOKEN_BUDGET|SECURITY_EVENT_RETENTION_DAYS|SECURITY_SIMULATION_DESTRUCTIVE_ENABLED|TELEGRAM_OUTBOX|WHATSAPP_OUTBOX|WHATSAPP_BRIDGE_URL|TELEGRAM_WEBHOOK|TELEGRAM_RATE_LIMIT|TELEGRAM_REPLY_GENERATION|PROMETHEUS_BASE_URL|GRAFANA_|CORS_ORIGINS" backend .env.example docker/docker-compose.yml infra/azure`

## Code Review Graph

Use code-review-graph before repo-wide reviews, architecture work, high-risk changes, or `AGENTS.md` updates.

Commands:

```powershell
code-review-graph update --repo .
code-review-graph build --repo .
code-review-graph status --repo .
```

MCP tools to use after refresh:

- `get_architecture_overview_tool(detail_level="minimal")`
- `list_communities_tool(detail_level="minimal", min_size=3, sort_by="size")`
- `get_knowledge_gaps_tool()`

Fresh graph status from the latest 2026-06-18 update:

- Nodes: 1820.
- Edges: 13485.
- Files: 322.
- Languages: python, javascript, typescript, tsx, powershell.
- Branch: `secuirity-layer`.

Recent graph communities from the 2026-06-18 security update:

- `ui-admin` (327 nodes): `frontend-next` TSX app routes/components.
- `services-service` (251): backend services.
- `routes-admin` (191): FastAPI routes.
- `tests-tests` (188): backend tests.
- `llm-provider` (110): LLM, embedding, and vector providers.
- `security-access` (84): auth, access control, rate limiting, security events.
- `database-repr` (35): database connection/models.
- `controllers-project` (33): project/document/query controllers.
- `versions-upgrade` (23): Alembic migrations.
- `utils-task` (23): task tracking/idempotency helpers.
- `tools-squad` (22): repo utility tooling.
- `backend-config` (21): settings/runtime/bootstrap config.
- `tasks-process` (16): Celery processing/indexing/query-generation/outbox tasks.
- `telegram-bot-bot` (16): legacy single Telegram bot.
- `monitoring-metrics` (13): Prometheus/Celery metrics.
- `models-incident` (9): incident domain models.

Graph warnings to remember from the latest update:

- High coupling exists between `routes-admin` and `security-access`.
- High coupling exists between `security-access` and `services-service`, reduced from 39 to 27 edges after moving Telegram answer generation into a worker task.
- `backend-config` fans into routes/services/tasks/providers; config changes need broad validation.
- `ui-admin` is large; frontend changes should be block-scoped and backed by browser checks.

Current graph hotspots worth extra tests/review:

- `backend/tasks/file_processing.py::_process_document`
- `backend/tasks/telegram_query.py::_generate_bot_reply`
- `backend/tasks/telegram_outbox.py::_deliver_pending_messages`
- `backend/controllers/query_controller.py::QueryController.answer_query`
- `frontend-next/src/lib/api/client.ts::apiRequest`
- `frontend-next/src/app/(company)/knowledge-bases/[projectId]/page.tsx`
- `frontend-next/src/app/(company)/telegram-bots/[botId]/page.tsx`
- `frontend-next/src/components/bots/BotFormDrawer.tsx`

## Architecture Summary

Runtime shape:

`Browser / Telegram -> FastAPI routes -> controllers -> services -> providers/tasks -> PostgreSQL/pgvector, Qdrant, external LLM APIs`

## Repository Map & Directory Layout

The repository root is kept strictly clean and minimal. Loose scripts, one-off patches, archives, and temporary logs must never reside in the root folder. All additions must be routed to their dedicated directory below, and this map must be kept synchronized.

### Root Files
- `AGENTS.md`: Primary agent operational map, architecture rules, and repo index (always updated).
- `README.md`: Project overview and developer onboarding.
- `LICENSE`: Project license.
- `.env` / `.env.example`: Secret and environment configuration.
- `.gitignore`, `.dockerignore`, `.code-review-graphignore`: Build & source control ignore lists.
- `app_config.example.json`, `bot_config.example.json`: Seed/bootstrap default config templates (active runtime copy lives in `uploads/config/`).

### Directory Tree & Purpose
- `backend/`: FastAPI application backend:
  - `backend/routes/`: API endpoint definitions (auth, projects, documents, query, bots, etc.).
  - `backend/controllers/`: Business flow orchestration.
  - `backend/services/`: Core logic (file loaders, chunkers, embeddings, bots, login security).
  - `backend/tasks/`: Celery asynchronous worker tasks (document indexing, telegram outbox/query).
  - `backend/providers/`: LLM, embedding, and vector database adapter implementations.
  - `backend/database/`: SQLAlchemy models (`models.py`), migrations (`alembic/`), connection pool.
  - `backend/models/`: Pydantic request/response schemas and DTOs (`incident_models.py`).
  - `backend/legacy_telegram_bot/`: Optional legacy single-bot implementation.
  - `backend/security/`: Authentication, JWT tokens, IP extraction, and access control.
  - `backend/monitoring/`: Prometheus metrics definitions.
- `frontend-next/`: Production Next.js 16 App Router UI (port `3001`, 25 consolidated routes):
  - `src/app/(auth)`: Login, signup, forgot-password, and reset-password views.
  - `src/app/(company)`: Company workspace (`/dashboard`, `/knowledge-bases`, `/smart-chat`, unified `/bots` hub, `/telegram-bots/[botId]`, `/whatsapp-bots/[botId]`, `/conversations`, `/security`, `/account`).
  - `src/app/(admin)`: Platform owner administration (`/admin`, `/admin/companies`, `/admin/bots`, `/admin/conversations`, `/admin/observability`, `/admin/settings`).
  - `src/lib/api/`: Typed API client methods and TanStack query keys.
- `docker/`: Container orchestration files:
  - `backend.Dockerfile`: FastAPI backend production container image.
  - `frontend.Dockerfile`: Next.js 14 frontend production container image.
  - `whatsapp-bridge.Dockerfile`: Baileys WhatsApp bridge container image.
  - `docker-compose.yml`: Multi-container production/local runtime stack.
  - `postgres/`: Postgres exporter configurations (`postgres/postgres_exporter.yml`).
  - `prometheus/`: Prometheus metrics scrape configuration (`prometheus/prometheus.yml`).
  - `grafana/`: Provisioning, datasources, and predefined dashboards.
  - `nginx/`: Reverse proxy configuration.
- `infra/azure/`: Production Azure Container Apps infrastructure:
  - `main.bicep`, `main.json`, `main.example.bicepparam`: Azure deployment templates.
- `scripts/`: Operational, automation, and tooling scripts:
  - `scripts/admin/`: User and database administrative tasks (`create_owner.py`, `create_sec_eng.py`, `check_user.py`, `list_users.py`, `reset_password.py`).
  - `scripts/deploy/`: Azure deployment and webhook synchronizers (`azure-deploy.ps1`, `sync-telegram-webhooks.ps1`, `run_on_azure.py`, `exclude.txt`).
  - `scripts/dev/`: Local Windows development runners (`run_hybrid_dev.bat` for fast live-reload hybrid dev, `setup.bat`, `start.bat`, `newstart.bat`, `stop.bat`, `load_env.ps1`, `parse_env.py`).

  - `scripts/tools/`: Repo auditing, testing, bundling utilities, and MCP servers (`scripts/scripts/tools/test_all.py`, `scripts/scripts/tools/frontend_backend_binding_audit.py`, `scripts/scripts/tools/combine_code.py`).
- `docs/`: Unified documentation & presentation hub:
  - `docs/architecture/`: Architecture diagrams, sequence flows, and system graph (`BIG_PROJECT_DOC.md`, `diagrams.md`, `project-graph.md`).
  - `docs/security-specs/`: 32 comprehensive security policy documents and threat models (`securityfeatures.md`, `1_security_configuration_layer.md` - `31_operational_security___availability_checks.md`).
  - `docs/reports/`: Security probe outputs, audit records, and investigation findings (`report.md`, probe reports).
  - `docs/notes/`: Audit reports and test session notes.
  - `docs/presentation/`: Pitch decks, slides, design graphics, and presentation web assets (`Final Presentation.pdf`, `presentation.html`, `telegram_whatsapp_discussion.html`, `ANSWERLY.png`).
- `specs/`: Spec Kit feature plans and roadmap tasks (e.g. `003-frontend-ui-upgrade/`, `008-new-front/`).
- `uploads/`: Active runtime data storage:
  - `uploads/config/`: Live JSON configurations (`app_config.json`, `bot_config.json`).
  - `uploads/documents/`: Ingested document files for RAG pipelines.
  - `uploads/logs/`: Application, task, and probe log files.
- `whatsapp-bridge/`: Baileys Node.js microservice bridge for WhatsApp customer integration. `src/inboundQueue.ts` persists incoming callbacks. `test/inboundQueue.test.cjs` covers replay after an outage and restart.
- `scratch/`: Local diagnostic scripts and temporary testing utilities (gitignored).

```mermaid
graph TD
    Frontend["Next.js frontend-next"] --> ApiClient["frontend-next/src/lib/api"]
    ApiClient --> Routes["FastAPI routes"]
    Telegram["Telegram webhook"] --> Routes
    Routes --> Security["security/auth/access"]
    Routes --> Controllers["controllers"]
    Controllers --> Services["services"]
    Services --> Providers["LLM/vector providers"]
    Services --> Database["PostgreSQL + pgvector"]
    Providers --> Qdrant["Qdrant optional"]
    Routes --> Celery["Celery tasks"]
    Celery --> Database
    Celery --> Providers
    Services --> RuntimeConfig["uploads/config"]
```

## Active Runtime Entry Points

Backend:

- `backend/main.py` includes health, projects, documents, query, stats, security, incidents, admin users, admin console, admin observability, bot integrations, conversations, Telegram webhook, bot config, app config, and auth routers.
- Health endpoints in code: `/`, `/health`, `/health/live`, `/health/full`, `/metrics`.
- Readiness endpoints return HTTP 503 on failure. /health/full includes the worker in readiness and reports embedding health separately.
- Admin observability endpoints: `/admin/observability/dashboards`, `/admin/observability/summary`.

Frontend:

- Production frontend source is `frontend-next/`; do not recreate the deleted `frontend/` directory.
- Run with `scripts/dev/newstart.bat` or `cd frontend-next; pnpm dev`.
- URL: `http://localhost:3001/login`.
- API base: local direct dev may use `NEXT_PUBLIC_API_BASE_URL=http://localhost:8000`; Docker/browser runtime uses `/api` through the Next.js rewrite so browser code never resolves Docker-only hosts such as `backend`.
- Production container image builds from `docker/frontend.Dockerfile` and binds Next.js to `0.0.0.0:3001`.
- Auth is still Bearer-token compatible and stored by the current frontend store; HttpOnly cookie migration is planned/historical, not current runtime.
- MFA is removed from the current runtime. Login returns standard bearer tokens; do not add `/mfa/*` frontend routes, MFA JWT claims, or MFA service dependencies without a new feature plan.
- `frontend-next/AGENTS.md` warns that local Next.js docs under `node_modules/next/dist/docs/` must be checked before Next.js API changes.

## Critical Flows

### Upload And Process

1. `POST /projects/{project_id}/documents` in `backend/routes/documents.py`
2. `DocumentController.upload_document()`
3. `FileService.save_upload_file()`
4. Celery `process_document_task()`
5. `DocumentLoaderService.load_document()`
6. `ChunkingService.chunk_document()`
7. `EmbeddingService.generate_embeddings()`
8. `VectorDBProvider.add_vectors()`

Rules:

- Document processing must go through Celery tasks. `DocumentController.process_document()` is a deprecated guard and should not become a route path again.
- A committed `uploaded` asset is durable processing intent. The upload returns the saved asset if the first Celery publish fails. Beat runs `backend.tasks.maintenance.recover_uploaded_documents` to redispatch aged uploads. Workers claim the asset row before indexing to avoid concurrent processing.
- Fresh pgvector embedding writes must use the same worker transaction/session that flushed new chunks, and row updates must be verified.
- Retries/failures must clear stale vectors for the current asset before rebuilding.

### Query

1. Frontend calls `POST /projects/{project_id}/query`.
2. `backend/routes/query.py::query_project`
3. `QueryController.answer_query()`
4. `QueryService.search_similar_chunks()`
5. `EmbeddingService.generate_single_embedding()`
6. `VectorDBProvider.search()`
7. `AnswerService.generate_answer()`

Rules:

- Preserve `owner_id` and `project_id` scoping through vector metadata/search.
- Query infra failures should surface sanitized `503` style failures, not fake successful fallback answers.
- Runtime retrieval flags live in `backend/runtime_config.py`.
- Projects with an active knowledge release filter allowed asset IDs before vector ranking. Legacy projects use their existing retrieval scope until first publication.
- The generation policy applies bounded retry and a process-local circuit breaker. Fallback model, economy model and answer caching are opt-in.
- Answer generation output is capped by `ANSWER_MAX_TOKENS`; do not raise it back to provider-breaking values.

### Production Telegram Customer Query

1. Telegram sends `POST /telegram/webhook/{integration_id}/{webhook_secret}`.
2. `TelegramWebhookService` resolves exactly one `BotIntegration`.
3. `ConversationService` persists customer, conversation, and customer message.
4. Webhook commits quickly and enqueues `backend.tasks.telegram_query.generate_bot_reply`.
5. `CustomerBotQueryService` calls `QueryController.answer_query()` with integration `owner_id` and `project_id` inside the worker.
6. Sources/retrieval metadata stay internal unless `show_sources_to_customer` is enabled.
7. Query task saves bot reply/fallback as `delivery_status="pending"`.
8. Celery `backend.tasks.telegram_outbox.deliver_pending_messages` leases pending or stale `sending` messages and delivers through `TelegramAPIService`.

Rules:

- No project fallback is allowed for Telegram webhook retrieval.
- Webhook registration sends Telegram `secret_token`, and `/telegram/webhook/*` verifies `X-Telegram-Bot-Api-Secret-Token` when `TELEGRAM_WEBHOOK_REQUIRE_SECRET_HEADER=true`.
- Webhook rate limiting should use Redis in production through `TELEGRAM_RATE_LIMIT_REDIS_URL` or Redis-backed `CELERY_RESULT_BACKEND`; in-memory fallback is per replica only.
- Bot tokens are encrypted, hashed for dedupe, never logged, and never returned to clients.
- Production webhook registration is centralized in `BotIntegrationService.register_webhook()`.
- After changing `PUBLIC_WEBHOOK_BASE_URL` or binding Azure custom domains, run `python -m backend.scripts.sync_telegram_webhooks --json` or `scripts/deploy/sync-telegram-webhooks.ps1`.
- Smoke tests that expect inline Telegram sends or inline answer generation are stale; current behavior is quick webhook ack, async query task, then durable outbox.
- Accepted customer messages are the durable reply inbox. backend/tasks/reply_recovery.py reconciles missed publishes and expired work for both channels. Reply workers fence stale claims before saving drafts or replies.
- Manual agent replies accept an optional Idempotency-Key. Outbox separates leased, sending, and uncertain states. Operators resolve uncertain delivery and approve held replies from the conversation thread.
- Outbox retries use `delivery_next_attempt_at` with exponential backoff configured by `TELEGRAM_OUTBOX_RETRY_BASE_SECONDS` and `TELEGRAM_OUTBOX_RETRY_MAX_SECONDS`.
- Group, supergroup, and channel messages (chat_type in ["group", "supergroup", "channel"] or negative chat_id) are strictly rejected and skipped at webhook ingress, query generation, and outbox delivery layers.

### Production WhatsApp Customer Query

1. Company users create `WhatsAppIntegration` records under `/whatsapp-integrations`.
2. `POST /whatsapp-integrations/{integration_id}/connect` asks the `whatsapp_bridge` service to initialize a Baileys session.
3. Bridge status changes are posted to `POST /whatsapp/webhook/{session_id}/status` and persisted on `WhatsAppIntegration.status`.
4. Customer messages are forwarded from the bridge to `POST /whatsapp/webhook/{session_id}`.
5. `WhatsAppWebhookService` persists the customer message and enqueues `backend.tasks.whatsapp_query.generate_whatsapp_reply`.
6. Reply delivery uses `backend.tasks.whatsapp_outbox.deliver_pending_messages` (triggered immediately upon reply generation, with periodic Celery Beat sweeps as reconciliation).

Rules:

- WhatsApp ingress deduplicates IDs at PostgreSQL and checks persisted customer blocking. Owner-scoped channel policy can pause either integration and hold future bot replies for human review.
- Production bridge callbacks and session management require the shared WHATSAPP_WEBHOOK_SECRET. Compose sets the internal bridge URL.
- WhatsApp session files and the bridge's `.inbound-queue/` live in the `WHATSAPP_SESSION_DIR` volume; Docker sets it to `/app/sessions`. The bridge saves inbound callbacks to disk before delivery and retries with the original message ID across restarts until FastAPI acknowledges them. Temporarily unavailable integrations return 503 to preserve queued callbacks.
- Bridge endpoint is configurable via `WHATSAPP_BRIDGE_URL` (default `http://127.0.0.1:3002` for hybrid dev, overridden to `http://whatsapp_bridge:3002` in Docker container stack). Never hardcode the bridge URL.
- Bridge callback back to FastAPI is configured via `BACKEND_URL` in `whatsapp-bridge/.env` (`http://127.0.0.1:8000` in dev, `http://backend:8000` in Docker).
- Hybrid dev runner (`scripts/dev/run_hybrid_dev.bat`) starts PostgreSQL, Redis, RabbitMQ, Qdrant in Docker, followed by FastAPI backend, Celery worker, Celery beat scheduler, WhatsApp Baileys bridge (port 3002), and Next.js frontend (port 3001).
- Bridge QR generation and reconnects are bounded by `WHATSAPP_QR_MAX_ATTEMPTS`, `WHATSAPP_QR_TTL_MS`, `WHATSAPP_RECONNECT_MAX_ATTEMPTS`, and `WHATSAPP_RECONNECT_DELAY_MS`.
- Persisted statuses include `pending`, `initializing`, `qr_ready`, `connected`, `disconnected`, `expired`, and `error`.
- Group messages (@g.us), broadcasts (@broadcast), and newsletters (@newsletter) are strictly rejected and blocked at bridge ingress, webhook processing, query generation, and outbox delivery layers.

### Project Reindex

1. `POST /projects/{project_id}/index`
2. Celery `index_project_task()`
3. Re-embed all project chunks.
4. Re-push vectors to the configured vector DB with owner-aware metadata.

## Ownership And Security Rules

- Ownership comes from JWT-backed `current_user`, never request payloads.
- Product role is DB-backed on `users.role`; default role is `company_admin`.
- `PLATFORM_OWNER_USERNAME` promotes a matching DB user to `platform_owner` after login.
- `/admin/*` and `/admin/observability/*` require `require_platform_owner_access()`.
- Privileged dependencies are role-based in the current runtime; MFA enforcement has been removed from active auth code.
- Company SaaS routes must filter by `owner_id == current_user.id`.
- Any route calling `ProjectController.get_project()` or `DocumentController.get_document()` must pass `owner_id`.
- `/stats/` is tenant-scoped in code; platform-wide stats are under `/admin/stats`.
- `GET /config/providers` and `POST /config/providers` require JWT-backed DB users.
- `GET /bot/config` is legacy/demo only, requires auth, validates owned `active_project_id`, and returns only public-safe fields plus deprecation context. Mutations also require auth.
- `BOT_API_*` and `AUTH_ADMIN_*` usernames are reserved service accounts and must not be available for normal signup/password rotation.
- Security simulation is non-destructive by default; destructive simulation requires `SECURITY_SIMULATION_DESTRUCTIVE_ENABLED=true`, platform-owner access, and an explicit `target_user_id`.
- Production CORS validation rejects wildcard, localhost, non-HTTP(S), and plain HTTP origins.
- Client IP extraction honors `X-Forwarded-For` only from configured trusted proxies.
- Unknown Alembic revision auto-stamping is local/dev recovery only; production must fail closed.
- Local compose should publish backend/local tooling on `127.0.0.1` unless deliberately deployed behind auth/proxy.
- Never hardcode secrets or local infrastructure credentials into MCP configs, frontend code, docs, or examples.
- Provision operator accounts explicitly using scripts/admin/create_owner.py. Startup does not create or reset a privileged account. Remove and rotate any credentials exposed by historical scripts. Use configured PLATFORM_OWNER_USERNAME and SECURITY_CYBERSECURITY_ENGINEER_USERNAMES for designated operators.
- User JWTs carry a session version enforced against the database. POST /admin/users/{id}/revoke-sessions invalidates old tokens and writes an audit record.


## Frontend Rules

Active feature: `specs/003-frontend-ui-upgrade`.

- Production work stays in `frontend-next/`.
- Do not create a second production app under `new front`.
- `specs/new front/TASK.md` is historical migration planning. Its statement that old `frontend/` remains is now stale.
- Do not use legacy `/bot/config` or `active_project_id` in the Next frontend.
- Every upgraded route must keep real `frontend-next/src/lib/api/*` calls, TanStack Query keys, auth guards, and mutation invalidation.
- No invented operational metrics or fake dashboards. Use backend data or explicit unavailable/empty states.
- Platform-owner observability must call backend `/admin/observability/*`, not browser-side Prometheus/Grafana credentials.
- Use shadcn/ui and local shared components first. Current added components include `chart`, `checkbox`, `drawer`, `empty`, `progress`, `switch`, and `tooltip`.
- Tables that need filtering/sorting/pagination should use the shared TanStack Table layer.
- Forms with validation should use React Hook Form and Zod.
- Use Playwright/browser checks for rendered UI changes, including desktop plus at least one smaller viewport when practical.

Important frontend files:

- Consolidated 25-route structure:
  - Root/Auth/System (6): `/`, `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/forbidden`.
  - Company workspace (11): `/dashboard` (absorbs onboarding checklist), `/knowledge-bases`, `/knowledge-bases/[projectId]`, `/smart-chat`, `/bots` (unified Telegram + WhatsApp channels hub), `/telegram-bots/[botId]`, `/whatsapp-bots/[botId]`, `/conversations`, `/conversations/[conversationId]`, `/security`, `/account`.
  - Admin console (8): `/admin` (absorbs platform stats), `/admin/companies` (absorbs role management), `/admin/companies/[companyId]`, `/admin/bots` (absorbs bot error filtering via `?filter=errors`), `/admin/conversations`, `/admin/conversations/[conversationId]`, `/admin/observability`, `/admin/settings` (absorbs global AI provider settings).
  - Legacy redirects in `frontend-next/next.config.ts`: `/onboarding -> /dashboard`, `/ai-settings -> /admin/settings`, `/telegram-bots -> /bots?channel=telegram`, `/whatsapp-bots -> /bots?channel=whatsapp`, `/admin/stats -> /admin`, `/admin/roles -> /admin/companies`, `/admin/errors -> /admin/bots?filter=errors`.
- Routes: `frontend-next/src/app/(auth)`, `(company)`, `(admin)`.
- API clients: `frontend-next/src/lib/api/*`.
- Query keys: `frontend-next/src/lib/api/queryKeys.ts`.
- Auth store: `frontend-next/src/store/auth-store.ts`.
- Layout: `frontend-next/src/components/layout/*` (`AppShell` switches to admin nav when `platform_owner` visits `/security`; `Sidebar` provides a real workspace switcher for `platform_owner` and uses `canAccessSecurityCenter` across desktop and `MobileNav`).
- Shared UI: `frontend-next/src/components/shared/*`, `frontend-next/src/components/ui/*`.
- Binding audit: `scripts/tools/frontend_backend_binding_audit.py`.
- E2E setup: `frontend-next/playwright.config.ts`, `frontend-next/tests/e2e/`.

UI upgrade status from `specs/003-frontend-ui-upgrade/tasks.md`:

- Completed foundations: dependencies, query keys, API error handling, shared table helpers, shared states, form helpers, global shell tokens/layout, binding audit, Playwright setup.
- Completed slices: admin observability backend/frontend, app shell/sidebar/topbar, company dashboard real-data panels, current binding-audit evidence.
- Still pending in spec: browser/e2e checks, login/signup polish, many page-level block upgrades, responsive/accessibility pass, final smoke/binding verification.

## Data And Storage

Main SQLAlchemy models in `backend/database/models.py`:

- `User`
- `Project`
- `KnowledgeRelease`
- `Asset`
- `Chunk`
- `BotIntegration`
- `TelegramCustomer`
- `WhatsAppIntegration`
- `WhatsAppCustomer`
- `MessengerIntegration`
- `MessengerCustomer`
- `InstagramIntegration`
- `InstagramCustomer`
- `Conversation`
- `ConversationMessage`
- `CeleryTaskExecution`
- `SecurityEventRecord`
- `AuditLog`

Storage notes:

- PostgreSQL is the primary relational store.
- `chunks.embedding` uses native pgvector.
- Qdrant remains an optional vector backend.
- `celery_task_executions` tracks durable ownership/workflow metadata by `celery_task_id`.
- Runtime config lives under `uploads/config/`; root `app_config.json` and `bot_config.json` are legacy/bootstrap copies.
- Persisted security events live in `security_events`; records include `is_simulation`, `delivery_status`, retention-aware indexes, and redacted metadata in dashboard/export responses. Retention defaults to `SECURITY_EVENT_RETENTION_DAYS=180`.
- Knowledge release membership and active pointers live in knowledge_releases and projects. The session version, WhatsApp inbox index, integration policy and review fields are in migration 20261127_01.
- Alembic runtime files live under `backend/alembic/`.

## Provider And Monitoring Map

Providers:

- Chat/embedding provider registry is in `backend/providers/llm/factory.py`.
- Active vector DB provider is resolved in `backend/providers/vectordb/factory.py`.
- Current production embedding options documented in code are `gemini` and `cohere`.
- Supported LLM Providers & Models:
  - Google Gemini: `gemini-3.8-flash`, `gemini-3.7-flash`, `gemini-3.6-flash`, `gemini-3.5-flash`, `gemini-2.5-flash`, `gemini-2.5-lite-flash`.
  - Groq (ultra-fast inference): `groq-gpt-oss-120b`, `groq-qwen-3.8-27b`, `groq-allam-2-7b` (Arabic specialized), `groq-gpt-oss-20b`.
  - Cohere (enterprise RAG & multilingual chat): `cohere-command-r`, `cohere-aya-expanse` (multilingual/Arabic 32B), `cohere-command-r7b`.
  - OpenRouter (free high-quota models): `openrouter-free` (auto router), `openrouter-gemma-4-26b-a4b` (262k context), `openrouter-minimax-m3-1` (1M context), `openrouter-nemotron-3-5` (1M context), `openrouter-gemini-2.0-flash`.
  - Cerebras (wafer-scale fast compute): `cerebras-gpt-oss-120b`, `cerebras-qwen-3.8-27b`, `cerebras-llama-3.1-8b`.
- Provider diagnostic test suite: `scripts/tools/test_all_providers.py`.

Monitoring:

- Backend Prometheus metrics are in `backend/monitoring/metrics.py` and mounted at `/metrics`.
- Celery worker metrics are exposed on worker port `9108`.
- Prometheus config: `docker/prometheus.yml`.
- Grafana provisioning/dashboards: `docker/grafana/provisioning/`, `docker/grafana/dashboards/`.
- Local dashboards can show expected `N/A` values for Docker Desktop/WSL noise, replication, or missing optional metrics.

## Local Runtime

- Setup: `scripts/dev/setup.bat`
- Backend stack only: `scripts/dev/start.bat`
- Backend plus Next frontend: `scripts/dev/newstart.bat`
- Stop: `scripts/dev/stop.bat`
- Backend URL: `http://localhost:8000`
- Frontend URL: `http://localhost:3001/login`
- Prometheus: `http://localhost:9090`
- Grafana: `http://localhost:3000`
- Resilience runbook: docs/notes/production-resilience-runbook.md. Azure worker scaling uses KEDA Redis-list rules. PostgreSQL HA is opt-in with an eligible SKU.
- Azure production deploy: `scripts/deploy/azure-deploy.ps1 -ResourceGroup <rg>` for default Azure Container Apps hostnames, or add `-RootDomain <domain> -BindCustomDomains` after DNS is ready. The deployed Bicep provisions Redis as an internal single-replica Container App.
- Local compose nginx is HTTP-only on `127.0.0.1:80`; it no longer requires local Let's Encrypt files or redirects to HTTPS.
- Compose health gates Redis, backend, frontend, and nginx startup so `/api` proxying waits for backend readiness.
- FastAPI startup Alembic migrations are serialized with a PostgreSQL advisory lock in `backend/database/connection.py` to avoid multi-worker migration races.

Validation commands:

```powershell
.venv\Scripts\python.exe scripts/tools/test_all.py
.venv\Scripts\python.exe scripts/tools/frontend_backend_binding_audit.py
.venv\Scripts\python.exe -m pytest -q backend/tests
cd frontend-next; pnpm lint
cd frontend-next; pnpm typecheck
cd frontend-next; pnpm build
cd frontend-next; pnpm exec playwright test
```

Known validation drift:

- `docs/notes/backend-services-test-report-2026-06-12.md` says backend runtime and tests were healthy, but `scripts/tools/test_all.py` had stale Telegram inline-send expectations.
- `frontend-next/test-results/**/error-context.md` files are transient Playwright artifacts, not product docs.

## Markdown Doc Trust Order

This refresh scanned project Markdown files with dependencies/build/runtime folders excluded. Use this trust order:

1. Code and config in `backend/`, `frontend-next/`, `docker/`, `scripts/dev/`, `.env.example`.
2. This `AGENTS.md`.
3. `README.md` for user setup and current stack.
4. `backend/ENDPOINTS.md` for endpoint inventory, but verify against code.
5. `docs/project-graph.md` for a denser architecture snapshot, but it was last marked 2026-04-21 and may miss newer routes.
6. `specs/003-frontend-ui-upgrade/*` for active frontend upgrade plan/status.
7. `specs/002-production-security-fixes/*`, `specs/new front/TASK.md`, `report.md`, and `docs/BIG_PROJECT_DOC.md` as historical/planning material unless code confirms them.

Known Markdown drift:

- `backend/ENDPOINTS.md` omits `/health/live` and `/health/full` and still describes `/stats/` as global in one place; code makes `/stats/` tenant-scoped.
- `specs/002-production-security-fixes/spec.md` and research discuss HttpOnly cookie migration, but later tasks/README say frontend Bearer-token behavior remains for now.
- `specs/new front/TASK.md` says the legacy `frontend/` should remain; current code removed it.
- `frontend-next/README.md` is mostly stock Next.js text and mentions port `3000`; actual frontend port is `3001`.
- `docs/BIG_PROJECT_DOC.md` is a combined source bundle and may include stale embedded copies.

## Before Editing

Retrieval/indexing:

- `backend/services/query_service.py`
- `backend/services/answer_service.py`
- `backend/tasks/data_indexing.py`
- `backend/tasks/file_processing.py`
- `backend/providers/vectordb/*`

Auth/security:

- `backend/security/auth.py`
- `backend/security/middleware.py`
- `backend/security/client_ip.py`
- `backend/routes/auth.py`
- `backend/services/login_security_service.py`

Uploads/documents:

- `backend/routes/documents.py`
- `backend/controllers/document_controller.py`
- `backend/services/file_service.py`
- `backend/services/document_loader.py`
- `backend/services/chunking_service.py`

Telegram SaaS:

- `backend/routes/bot_integrations.py`
- `backend/routes/telegram_webhook.py`
- `backend/routes/conversations.py`
- `backend/services/bot_integration_service.py`
- `backend/services/telegram_webhook_service.py`
- `backend/services/conversation_service.py`
- `backend/services/customer_bot_query_service.py`
- `backend/tasks/telegram_query.py`
- `backend/tasks/telegram_outbox.py`

WhatsApp SaaS:

- `whatsapp-bridge/src/index.ts`
- `whatsapp-bridge/src/whatsappClient.ts`
- `backend/routes/whatsapp_integrations.py`
- `backend/routes/whatsapp_webhook.py`
- `backend/routes/conversations.py`
- `backend/services/whatsapp_integration_service.py`
- `backend/services/whatsapp_webhook_service.py`
- `backend/services/conversation_service.py`
- `backend/services/customer_bot_query_service.py`
- `backend/tasks/whatsapp_query.py`
- `backend/tasks/whatsapp_outbox.py`
- `frontend-next/src/app/(company)/bots/page.tsx`
- `frontend-next/src/app/(company)/whatsapp-bots/[botId]/page.tsx`

Admin/observability:

- `backend/routes/admin_console.py`
- `backend/routes/admin_users.py`
- `backend/routes/admin_observability.py`
- `backend/services/observability_service.py`
- `frontend-next/src/app/(admin)/admin/*`
- `frontend-next/src/components/admin/*`

Frontend block work:

- `specs/003-frontend-ui-upgrade/tasks.md`
- `specs/003-frontend-ui-upgrade/api-binding-inventory.md`
- `specs/003-frontend-ui-upgrade/block-map.md`
- `specs/003-frontend-ui-upgrade/validation-evidence.md`
- `frontend-next/src/lib/api/*`
- `frontend-next/src/components/shared/*`

## Update Rules For This File

Update immediately when:

- A route, controller, service, provider, task, model, migration, or major frontend route/component is added, removed, or renamed.
- Auth, ownership, tenant scoping, platform-owner access, token handling, or trusted-proxy logic changes.
- Vector metadata shape or retrieval/indexing behavior changes.
- Runtime config flags or provider registries change.
- Frontend entrypoints, API bindings, auth flow, or validation workflow changes materially.
- A known bug is discovered or fixed.
- Code-review graph communities change meaningfully after a full build.

Keep updates compact, path-based, and code-grounded.

## Developer Rules & Pitfalls

- Historical review evidence: docs/reports/project-review-2026-10-27.md. Startup credential resets, reply recovery, WhatsApp blocking, bridge build and bridge auth were addressed in specs/009-production-resilience. Validate live deployments with docs/notes/production-resilience-runbook.md.

- **Celery Auto-Reload Issue**:
  - **Problem**: When changing backend code that runs inside Celery background tasks (such as `whatsapp_query.py`, `telegram_query.py`, or `answer_service.py`), the changes do not take effect immediately because Celery workers do not auto-reload like FastAPI does with `uvicorn --reload`. This leads to confusion where fixes appear not to work.
  - **Solution/Rule**: Always manually restart the background services using `stop.bat` followed by `newstart.bat` (or `start.bat`) after modifying any code executed by Celery tasks. Do not assume the code is broken if it doesn't run immediately; check if it requires a worker restart first.
- **Trailing Slash API Redirect Proxy Pitfall**:
  - **Problem**: In a Dockerized/proxied setup, if the client makes a request to a URL with a trailing slash (e.g. `/api/conversations/`), and the backend (FastAPI/Starlette) has the route registered without a trailing slash (e.g. `/conversations`), the backend responds with a `307 Temporary Redirect` to the canonical URL (e.g., `http://backend:8000/conversations`). The browser client receives this redirect and attempts to fetch from the internal docker hostname `backend:8000`, which is unresolvable outside the container, throwing a `Network/Connection Error: Failed to fetch`.
  - **Solution/Rule**: Always ensure that frontend API calls constructed with suffix query params do not resolve to paths ending with a trailing slash when the parameters are empty. For example, use `/conversations${suffix}` instead of `/conversations/${suffix}` where suffix might be empty.
- **Message Language Detection Inconsistency**:
  - **Problem**: When a bot (Telegram or WhatsApp) replies, the language parameter passed to the LLM query was resolved purely using either the customer's Telegram interface language code (`language_code`) or was hardcoded to `"en"` (for WhatsApp). This meant that if an Arabic customer sent a message to a WhatsApp bot or had their Telegram app interface set to English, the LLM prompt was constructed in English (under the hood), which caused the LLM to either generate answers in English, mix both languages, or reply inappropriately.
  - **Solution/Rule**: Always detect the language code dynamically from the incoming message content (using simple regex checks for Arabic Unicode range `\u0600-\u06FF` vs English alphabet `a-zA-Z`) before querying the RAG system to ensure the generated system prompt and user query align with the customer's input language.
- **psycopg2 URL Connection Option Pitfall (ssl=require vs sslmode=require)**:
  - **Problem**: When SQLAlchemy is used in a synchronous context (such as in Alembic migrations or database initialization) with the `psycopg2` driver, passing a connection string containing `ssl=require` (which is accepted by `asyncpg` and some other drivers) throws a `psycopg2.ProgrammingError: invalid dsn: invalid connection option "ssl"`. This is because `psycopg2` (and the underlying C-library `libpq`) expects `sslmode=require` instead of `ssl=require`.
  - **Solution/Rule**: In `get_sync_database_url()` in `backend/database/connection.py` and `_sync_database_url()` in `backend/alembic/env.py`, always explicitly check if `ssl=require` is present in the URL query string, and replace it with `sslmode=require` to prevent gunicorn worker boot failures and database connection errors.

## MCP And Tooling

- Use code-review-graph for repo structure, hotspots, and impact context.
- Use GitHub MCP for repo, PR, issue, and review context.
- Use Context7 before answering framework/library version questions.
- Use OpenAI Developer Docs MCP for OpenAI, Codex, and API questions.
- Use Playwright MCP or local Playwright for UI/browser verification.
- Use filesystem MCP only inside this repository root.
- Use Repomix only when a compact AI-friendly package is useful.
- Do not add Postgres MCP unless a safe read-only database URL is already available.
- For Jira-backed planning, use `.github/prompts/squad-workflow.prompt.md`; the wrapper is `scripts/tools/squad_mcp_server.py`.

<!-- SPECKIT START -->
For additional context about technologies to be used, project structure,
shell commands, and other important information, read the current plan:
`specs/007-whatsapp-integration/plan.md`
<!-- SPECKIT END -->
