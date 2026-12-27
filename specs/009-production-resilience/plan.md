# Implementation Plan — Production resilience

Branch codex/009-production-resilience · 2026-11-27 · [Specification](spec.md)

Use PostgreSQL as the authority for accepted work, live knowledge releases and session revocation. Celery wakes workers and reconciles durable state. Apply bounded, configurable policy at the model generation boundary. Update the deployed Azure Bicep source and verify changes locally where facilities permit.

## Technical context and constitution check

FastAPI, SQLAlchemy async, Alembic, PostgreSQL/pgvector, optional Qdrant, Celery/Redis, Node/Baileys and Azure Container Apps. The checked-in constitution is an unfilled template. Apply repository AGENTS.md gates for tenant isolation, migration compatibility, no hardcoded credentials, scoped source edits, graph refresh and failure-path validation. Preserve existing service boundaries.

## Phase 0

[Implementation research](research.md) records provider and protocol restrictions, failure windows, and alternatives. CRM activation depends on a named provider and authorized mappings.

## Phase 1

[Data model](data-model.md), [contracts](contracts/operations.md), and [quickstart](quickstart.md) define state transitions and verification. Main surfaces are backend routes, services, database and tasks, the WhatsApp bridge, and the Azure deployment template. Existing browser/API entry points continue to use the same auth and ownership scopes. Existing projects retain legacy retrieval until their first release. Cloud HA remains opt-in because it changes SKU and cost.

## Phase 2

[Dependency-ordered implementation tasks](tasks.md). Verify migrations in order, exercise local fault cases and review staged rollout limitations before reporting completion.

