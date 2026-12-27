# Feature Specification — Production resilience

**Branch** codex/009-production-resilience  
**Created** 2026-11-27  
**Status** Reviewed for planning

## User scenarios and testing

### US1 — Preserve messages and avoid duplicate replies (P1)

As a customer I can retry a channel event without creating a duplicate message or reply, and a temporary queue failure does not strand accepted work.

1. A repeated inbound event with a channel ID creates one customer message. An existing message with pending generation remains recoverable.
2. A worker recovers reply jobs after a missed publish or an expired processing claim. Reprocessing a completed job cannot create another reply.
3. Definite transient send failures are retried. An ambiguous send is visible for investigation and does not trigger an automatic duplicate.
4. Repeating a manual send with the same explicit request key returns the original message.

### US2 — Fail safely and recover infrastructure (P1)

As an operator I can detect database and worker unavailability, verify backup recovery, opt into database HA, and respond to a queue backlog.

1. A database failure makes readiness fail while process liveness can remain healthy.
2. The deployment readiness check fails when a critical dependency is unavailable.
3. The restore procedure validates a separate target and records cutover and rollback. HA and worker scaling configuration is checked without changing a live deployment.

### US3 — Degrade safely when models fail or cost rises (P2)

As a bot owner I receive a bounded response when a model is unavailable and can control per-request AI usage.

1. Transient generation failures get bounded retry and an optional distinct fallback. Permanent failures are excluded from retry.
2. A repeatedly failing model is temporarily skipped. A limited probe can re-enable calls.
3. Use of a fixed cheaper route and short-lived reuse can be explicitly enabled. Reuse respects tenant, model, prompt, and knowledge context.

### US4 — Keep customer data and answers current (P2)

As a company operator I can use fresh contact data and explicitly publish a prepared knowledge release, and review answers where policy requires it.

1. Missing channel profile data preserves an existing value. Explicit supplied updates affect only that contact.
2. Once a project publishes its baseline release, draft documents remain out of live retrieval until publication. A failed publication leaves the prior release active, and rollback can select an existing eligible release.
3. A configured review gate holds bot output for the human operator. Representative regression cases cover grounding, missing evidence, and review behavior.

### US5 — Contain exposure and handle integration failure (P1)

As an incident responder I can revoke a compromised user's existing sessions and pause an affected messaging integration. For a CRM incident I can distinguish an active connector from a future integration.

1. Session revocation invalidates JWTs already issued to the affected user. An integration pause stops new bot replies and queued delivery until deliberately resumed.
2. The incident procedure covers upstream credential rotation, evidence preservation and staged recovery.
3. The application has no active CRM provider. An activation contract specifies idempotency, retry and reconciliation requirements. Live CRM synchronization requires a provider and event mapping.

## Requirements

- **FR-001** — Dedupe inbound messages and recover durable reply intent.
- **FR-002** — Preserve send state and distinguish uncertain from definitely failed deliveries.
- **FR-003** — Support optional idempotency keys for manual sends.
- **FR-004** — Separate readiness and liveness and document PostgreSQL HA and recovery.
- **FR-005** — Bound generation attempts, apply configured fallback and circuit breaking.
- **FR-006** — Cap request size as appropriate, support explicit economy routing and scope optional caching.
- **FR-007** — Update contacts incrementally without clearing omitted fields.
- **FR-008** — Stage, activate and roll back knowledge releases with tenant scoping.
- **FR-009** — Provide human review and executable regression evaluation.
- **FR-010** — Provide defensive session revocation, channel containment and operational response.
- **FR-011** — Configure backlog-based worker scaling with a bounded replica cap.
- **FR-012** — Document CRM activation contract because the repository has no active CRM integration.

## Success criteria

- **SC-001** — Fault-injection checks demonstrate recovery after a missed reply dispatch and show that repeat delivery does not create another inbound record.
- **SC-002** — An uncertain send is held, and a definitely transient failure remains eligible for retry.
- **SC-003** — Unavailable database returns failing readiness; liveness stays process-only.
- **SC-004** — Deterministic regression checks show a bounded provider attempt count and fresh, tenant-isolated retrieval from the selected release.
- **SC-005** — Tests verify protected operations reject revoked sessions and review-mode responses remain held until an operator acts.

## Assumptions

Live cloud infrastructure, credentials, and CRM configuration are outside repository-level implementation validation. Existing tenant ownership rules govern all new actions. Defaults preserve current model and publication behavior until a company or operator opts in.
