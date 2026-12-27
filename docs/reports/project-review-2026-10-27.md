# Project review — 2026-10-27

Reviewed commit: `c0e70c632dc4cc3c2837949931fd02d344af691f` on `master`.
Existing local edits to `scripts/dev/run_hybrid_dev.bat` and `scripts/tools/combine_code.py` were preserved. Application source was not changed. This is a source and local validation review, not a penetration test of a deployed environment.

## Findings

### R1 — P0: Startup creates and resets a platform-owner account with a fixed password

Evidence: `backend/database/connection.py:368-407`; startup caller: `backend/main.py:92`.

`ensure_default_owner()` creates an ACTIVE platform-owner account with a literal password embedded in source. If that exact account already exists, startup promotes it and overwrites its password with the same literal. This runs without an environment guard and independently of `PLATFORM_OWNER_USERNAME`. Normal DB-backed authentication accepts bcrypt credentials, and administration authorizes the DB role.

Impact: a fresh or active bootstrap account has publicly discoverable administrator credentials. Changing its password does not survive application restart. Production secret validation does not prevent this path. No deployed account was queried or used during this review.

Validation: extracted the actual nested function using Python AST and executed it against isolated mock sessions. Both account creation and existing-account password reset produced a platform-owner role and a hash matching the fixed source credential.

Fix: remove unconditional account seeding/password resets from startup. Use explicit, one-time provisioning with supplied secrets; audit existing bootstrap accounts and invalidate affected credentials/sessions after remediation.

### R2 — P1: Unauthenticated session deletion can escape the WhatsApp session directory

Evidence: `whatsapp-bridge/src/index.ts:34-38`; `whatsapp-bridge/src/whatsappClient.ts:49-50,92-96,302-314`.

The DELETE route accepts an arbitrary decoded `sessionId`, then calls `deleteSession()`. That function calls recursive file cleanup even when the ID is absent from the session map. `sessionPathFor()` simply joins the ID to the sessions directory, without UUID validation or checking the resolved path remains inside the directory. Parent path segments can therefore resolve outside the intended storage root.

Impact: callers who can reach the bridge can request recursive deletion beyond one session, subject to process filesystem permissions. The bridge API has no authentication middleware. Compose publishes this port on loopback; hybrid Node startup does not specify a loopback bind address, so actual remote exposure depends on host firewall/network configuration.

Validation: non-destructive path calculation confirmed that a parent segment escapes the root. A separate local Express instance with the same route pattern decoded an encoded path segment to `../..` and confirmed the escape using a stub handler. No request was sent to the actual bridge and no filesystem mutation was performed.

Fix: authenticate bridge management requests, accept only generated session UUIDs, and verify resolved paths are strict descendants of the session root before every read/write/delete. Bind appropriately for each runtime.

### R3 — P1: WhatsApp bridge does not compile, and inbound forwarding references an undefined variable

Evidence: `whatsapp-bridge/src/whatsappClient.ts:56-57,247-248`; `docker/whatsapp-bridge.Dockerfile:11`.

`bridgeSecret` is referenced in both status and message forwarding, but never declared. TypeScript reports four TS2304 errors. The Dockerfile runs the build, so a fresh bridge image fails to build. If emitted JavaScript is run despite compilation failure, these forwarding paths throw before calling the backend.

Validation: bridge build exited with code 2 and those four errors. The pnpm invocation also attempted dependency reconciliation and reported an exotic-subdependency restriction for `libsignal`; the undeclared-symbol errors are independently present in the source.

Fix: initialize the configured bridge secret before callbacks use it, ensure environment loading precedes module-level configuration reads, and add bridge compilation to CI.

### R4 — P1: WhatsApp loses reply generation after a commit/enqueue failure

Evidence: `backend/services/whatsapp_webhook_service.py:74-95`; `backend/celery_app.py:158-182`.

The customer message is committed before publishing its reply task. If publishing fails, the row remains saved with generation status `queued`. Replaying the webhook finds the duplicate and returns `idempotent_skip` before trying to enqueue again. Scheduled outbox tasks reconcile outgoing replies, not incoming messages still awaiting generation.

Impact: transient broker failure or a process crash between commit and enqueue leaves a customer message permanently without a reply task. The bridge currently does not retry backend failures either (R6).

Validation: invoked the actual service with an isolated mocked broker failure, then replayed the same message. The replay returned `idempotent_skip`, and enqueue was called only once across both attempts.

Fix: persist reply-generation jobs transactionally and reconcile pending/stale jobs. Duplicates should safely restore missing work without generating duplicate replies. Telegram generation claims also need explicit recovery verification: expiring a claim alone does not schedule its retry.

### R5 — P1: Blocking a WhatsApp customer does not prevent subsequent bot replies

Evidence: `backend/services/conversation_service.py:442-460`; `backend/database/models.py:307-338`; `backend/services/whatsapp_webhook_service.py:62-93`.

`block_customer()` assigns `customer.is_blocked = True`, but `WhatsAppCustomer` has no mapped `is_blocked` column. This is only a temporary Python attribute. The WhatsApp webhook does not check it, and conversation lookup only reuses open/escalated conversations, allowing a new open conversation after the previous one was blocked. Generation and delivery also omit customer-block checks.

Impact: the UI can report a blocked conversation while the same WhatsApp customer continues triggering LLM work and receiving replies.

Validation: SQLAlchemy inspection confirmed `is_blocked` is absent from both the mapped columns and mapped instance attributes after assignment. Traced ingress, generation, delivery, and new-conversation selection.

Fix: add a persisted block flag with a migration and enforce it at ingress and before background generation/delivery. Add a block-then-message regression test using fresh ORM sessions.

### R6 — P2: Bridge forwarding drops backend failures without retry or durable storage

Evidence: `whatsapp-bridge/src/whatsappClient.ts:230-265`.

Forwarding awaits `fetch()` but does not inspect the HTTP response. A 401/404/500 response is treated as a completed send. Network exceptions are logged and the message is discarded; there is no durable retry queue.

Impact: transient backend outages or webhook rejection silently lose customer messages, independently of outgoing reply delivery reliability. This remains after fixing R3.

Fix: check response success and persist inbound forwarding attempts for bounded retries, using the original message ID for backend deduplication.

### R7 — P2: Missing WhatsApp webhook secret disables authentication in production too

Evidence: `backend/routes/whatsapp_webhook.py:28-38`; `backend/config.py:405-408,442-493`; `docker/docker-compose.yml:291-296`.

The verifier returns immediately when the configured secret is empty, without checking the environment. Production settings validation does not require this secret. The Compose bridge environment does not pass it either.

Impact: when deployed without that setting, anyone who obtains a session ID can forge message or status callbacks. Session UUIDs reduce guessing but are not a replacement for verifying the callback sender. Whether any existing deployment is missing the secret was not inspected.

Fix: fail closed in production; provision a shared callback secret to both services and verify correct/missing/incorrect headers in tests.

### R8 — P2: Compose does not configure the bridge URL for backend and worker containers

Evidence: `docker/docker-compose.yml:1-15,283-300`; `backend/config.py:401-404`; `backend/tasks/whatsapp_outbox.py:165-168`.

The shared app environment does not set `WHATSAPP_BRIDGE_URL` to the Compose service address. The settings default is loopback, which refers to the current backend or worker container rather than the bridge container. The integration routes can use a runtime JSON override, but the outbox reads settings directly, so a runtime-only override does not fix delivery.

Impact: a clean deployment using the committed defaults cannot consistently connect to or deliver through the separate bridge service. An explicit private environment override may mask this; private environment/config contents were not inspected.

Fix: set `WHATSAPP_BRIDGE_URL=http://whatsapp_bridge:3002` in the shared Compose environment and use one consistent resolver for management and delivery.

### R9 — P2: Observability tabs lose their accessible labels on mobile

Evidence: `frontend-next/src/components/admin/AdminObservabilityPanel.tsx:143-148`.

Each tab consists of a decorative icon and category text inside `hidden sm:inline`. At mobile widths the text is removed from the accessibility tree, and there is no `aria-label` or visually hidden label on the trigger. The named Database tab is therefore unavailable to assistive technology at that viewport.

Validation: the desktop observability test passed; its mobile counterpart rendered telemetry but timed out locating the tab named Database. The source confirms the responsive removal of the only text label.

Fix: give every trigger a persistent accessible name using `aria-label` or visually hidden text, while retaining the desired compact visual style.

## Validation

| Check | Result |
| --- | --- |
| Backend pytest suite | 155 passed, 17.22 seconds |
| Frontend typecheck | Passed |
| Frontend production build | Passed; 29 static pages generated |
| Frontend lint | Failed: 2 errors in `smart-chat/page.tsx:49,56`; 36 warnings |
| Frontend/backend binding audit | Completed across 127 files; 3 static-route warnings |
| WhatsApp bridge build | Failed: four undefined `bridgeSecret` errors; dependency reconciliation also reported a `libsignal` restriction |
| Isolated bootstrap reproduction | Creation and password reset confirmed |
| Isolated WhatsApp enqueue-failure replay | Lost-work condition confirmed |
| ORM block-field inspection | Missing mapped persistence confirmed |
| Session path calculation | Escape confirmed without performing deletion |
| Existing browser tests | Installed missing Chromium headless shell, then reran: 1 passed, 5 failed in 53.6 seconds |

The lint errors are delivery-check failures, not evidence of a production outage. Existing browser tests mock backend responses and cannot establish live database/worker/integration correctness even when passing. The company dashboard test currently intercepts trailing-slash URLs such as `**/projects/`, while the actual frontend client calls `/projects`; requests consequently escape the mocks and reach the absent backend. Update mock URLs alongside API-client changes before relying on this suite as an isolated UI check.

Final browser failures: company dashboard on desktop and mobile (mock mismatch and backend connection refused); mobile observability (R9); forbidden-access checks on both viewports (counter expected 0, observed 1, although navigation reached `/forbidden`). The latter tests use a broad `**/admin/observability/**` interceptor; the counted request was not classified as API versus page/navigation traffic. This is an unresolved test result, not evidence of backend authorization bypass. `RoleGuard` includes synchronous role checks, and backend observability routes require platform-owner access.

## Scope and remaining uncertainty

Traced startup/authentication, project/document/query ownership, RAG indexing/retrieval, Telegram and WhatsApp reception/generation/delivery, Compose wiring, frontend API/session handling, and the available validation setup. Query routes propagate authenticated ownership, and retrieval hydration rechecks owner/project scope; no confirmed cross-company read was found in the inspected paths. This does not prove every endpoint is isolated.

No live PostgreSQL, broker, provider, Telegram, WhatsApp, or Azure deployment was exercised. No customer messages were sent, no account was created/reset in a real database, and no destructive deletion was tested. Migration rollback, real worker interruption/concurrency, retrieval quality, and full visual/accessibility QA remain unverified.

The graph matched the reviewed HEAD: 2,198 nodes, 19,249 edges, 359 files. Its risk score and test-gap count were used for navigation, not treated as confirmed defects. The available CI workflow is a secret scan; it does not run these application checks. The all-green backend suite includes mocks/static checks and currently misses the confirmed startup, WhatsApp persistence, and queue-recovery failures.

Priority: resolve R1 and R2 first, then restore bridge compilation and message reliability before treating WhatsApp support as production-ready.
