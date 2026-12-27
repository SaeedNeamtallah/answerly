# Verification

1. Run Alembic heads, migration SQL generation, focused pytest, and the WhatsApp bridge build.
2. Simulate a missed Celery wake-up after message commit, run the reply sweep, and verify exactly one generated reply row.
3. Simulate a definite connection failure and an ambiguous timeout. Verify retry and operator attention respectively.
4. In staging, disconnect PostgreSQL and verify readiness 503 with liveness 200. Deploy with ready database/worker and verify HTTP 200. Follow the PostgreSQL restore procedure in the operational runbook.
5. Stage replacement documents, publish and roll back while querying with both configured vector providers. Verify tenant scope and omission of drafts.
6. Run deterministic provider, budget, review and revocation regressions. In staging, check real model failures, queue backlog scaling and containment with authorized test integrations.



## Recorded verification

- 172 backend tests passed.
- The conversation workflow passed in desktop Chromium and a Pixel 5 viewport using mocked API responses.
- Frontend typecheck, the WhatsApp bridge TypeScript build, Docker Compose config, Alembic SQL generation and the active Azure Bicep build passed.
- A temporary PostgreSQL 16 instance verified the feature migration on a baseline schema, concurrent WhatsApp ID deduplication, recovery after missed wake-up, claim fencing, ambiguous delivery remaining held across sweeps, preserved contact fields, and knowledge publication and rollback. It also verified backfill with historical duplicates and blocked customers. The baseline schema used a test substitute for the pgvector column, so this exercise did not measure vector ranking.
- Azure HA enablement, PITR, scaling under load, model response quality and live channel delivery require staged verification. The [runbook](../../docs/notes/production-resilience-runbook.md) defines the steps.
