# Phase 0 — Implementation research

## Inbound webhooks and dispatch

**Decision** — Persist accepted inbound messages and their reply intent in one transaction. Scope the WhatsApp unique index to inbound rows. Use a bounded sweep and fence expired work before final writes. Guard migrations against historical duplicate IDs.

**Rationale and pitfalls** — A broker publish after commit can fail, and a broker acknowledgement alone cannot certify that the job completed. Celery redelivery can repeat work. PostgreSQL row locks apply to a transaction and cannot protect network I/O after commit. Avoid resetting completed rows to queued or accidentally replaying history without an explicit intent.

**Alternatives** — An inbox table is viable but the accepted customer message already carries reply state here. A transaction spanning broker and database is unavailable.

[Celery delivery semantics](https://docs.celeryq.dev/en/stable/faq.html#should-i-use-retry-or-acks-late) · [PostgreSQL locking](https://www.postgresql.org/docs/16/sql-select.html#SQL-FOR-UPDATE-SHARE) · [Telegram webhook retries](https://core.telegram.org/bots/api#setwebhook)

## Outbound sends

**Decision** — Distinguish definite rejection from uncertain external acceptance. Lease unattempted work separately from sending. Retry known transient failures; hold ambiguous sends for review. Only retry Telegram HTML as plain text on a confirmed parse rejection.

**Rationale and pitfalls** — An upstream may accept a request before the connection breaks. Telegram sendMessage exposes no client idempotency key. An outbox prevents lost intent but alone cannot provide exactly-once external effects.

**Alternatives** — Automatically replaying all timeouts favors delivery and can duplicate a reply. Reconciliation by remote ID only works when the remote side exposes a supported lookup.

[Transactional outbox](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html) · [Telegram sendMessage](https://core.telegram.org/bots/api#sendmessage) · [HTTPX exception classes](https://www.python-httpx.org/exceptions/)

## Model outages and cost

**Decision** — Configure distinct fallback, bound total wall time, retry transient failures at one layer and reopen via a limited probe. Scope optional exact reuse to tenant and actual prompt, selected route and context fingerprint. Bound input as well as output and avoid caching fallback messages.

**Rationale and pitfalls** — Stacked retries multiply traffic, and failing credentials should not be retried. Independent worker processes can each have their own breaker unless shared storage is used. Sending private context to another provider requires explicit configuration. An answer cached before retrieval can survive a document update.

**Alternatives** — A distributed global spend budget requires authoritative usage or pre-call reservations across workers and was evaluated separately from per-request limits.

[AWS retry guidance](https://docs.aws.amazon.com/wellarchitected/latest/framework/rel05-bp03.html) · [Azure circuit breaker](https://learn.microsoft.com/en-us/azure/architecture/patterns/circuit-breaker)

## Knowledge and evaluation

**Decision** — Resolve the allowed asset snapshot once and filter before nearest-neighbor ranking; publish an already-indexed snapshot with a PostgreSQL pointer. Record review drafts independently of delivery eligibility. Use deterministic bilingual evidence and fallback regression fixtures.

**Rationale and pitfalls** — Filtering after ranking starves results when drafts dominate the nearest neighbors. Two independently mutable active pointers can diverge. A source retrieved but omitted by the input budget cannot support a citation. Live model quality needs evaluation beyond deterministic contract checks.

**Alternatives** — Copying an entire project per revision changes project identity and duplicates unrelated assets. Live model graders add cost and require calibration.

[Qdrant filters](https://qdrant.tech/documentation/search/filtering/) · [PostgreSQL transactions](https://www.postgresql.org/docs/current/tutorial-transactions.html) · [Evaluation best practices](https://developers.openai.com/api/docs/guides/evaluation-best-practices)

## PostgreSQL recovery, scaling and incident response

**Decision** — Separate readiness and liveness. Use separate-server PITR drills, opt-in compatible HA, and capped backlog-based worker scaling. Persist per-user session invalidation and allow operators to contain messaging integrations independently of transport status.

**Rationale and pitfalls** — Connection checkout pre-ping cannot rescue a broken in-flight transaction. PITR rewinds internal delivery records, while the channel's external effects remain. HA cannot undo logical corruption. An external LLM outage should not restart the API. Queue length does not include all in-flight work. Revocation must cover both local and OAuth token issuance, including legacy tokens.

**Alternatives** — Global signing-key rotation is an emergency control with broader impact; upstream integrations still require their own credential rotations.

[SQLAlchemy disconnect handling](https://docs.sqlalchemy.org/en/20/core/pooling.html#disconnect-handling-pessimistic) · [PostgreSQL continuity](https://learn.microsoft.com/en-us/azure/postgresql/backup-restore/concepts-business-continuity) · [Container Apps probes](https://learn.microsoft.com/en-us/azure/container-apps/health-probes) · [KEDA Redis lists](https://keda.sh/docs/2.18/scalers/redis-lists/) · [NIST incident response](https://csrc.nist.gov/pubs/sp/800/61/r3/final)

## CRM

**Decision** — Define the activation contract and acceptance gates. A live adapter requires the vendor API, credential scope, mappings and supported idempotency or remote lookup behavior.

**Rationale and pitfalls** — Retry classification and reconciliation depend on the vendor contract. Replaying a write with unknown remote acceptance can duplicate side effects.

[Transactional delivery guidance](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html)

