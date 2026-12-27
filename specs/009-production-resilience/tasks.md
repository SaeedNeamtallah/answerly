# Implementation Tasks — Production resilience

## Setup

- [x] T001 Verify Spec Kit, create feature branch, refresh code graph, and research failure modes in research.md.
- [x] T002 Resolve business scope in spec.md and define data and API contracts.

## US1 — Messaging durability

- [x] T003 [US1] Add failure-path coverage for missed dispatch, duplicate events and ambiguous delivery in backend/tests/.
- [x] T004 [US1] Persist inbound and manual deduplication, recover reply claims, and fence final writes in backend/database/, backend/services/, and backend/tasks/ (FR-001, FR-003, SC-001).
- [x] T005 [US1] Classify outbound failures, hold uncertain operations, and expose operator resolution in backend/tasks/, backend/services/, and backend/routes/conversations.py (FR-002, SC-002).

## US2 — Infrastructure readiness

- [x] T006 [US2] Add readiness regressions and update backend/routes/health.py and infra/azure/main.bicep (FR-004, SC-003).
- [x] T007 [US2] Document and validate opt-in PostgreSQL HA, independent PITR verification and backlog-driven worker scaling in infra/azure/ (FR-004, FR-011).

## US3 — Model resilience and cost

- [x] T008 [US3] Test retry, fallback, circuit opening and aggregate deadline in backend/tests/; implement at backend/services/answer_service.py and backend/providers/llm/ (FR-005, SC-004).
- [x] T009 [US3] Apply bounded context and prompt usage, opt-in economy routing and tenant/content-scoped reuse in backend/services/answer_service.py (FR-006).

## US4 — Current data and answer quality

- [x] T010 [US4] Preserve omitted contact fields in backend/services/conversation_service.py and exercise both channels (FR-007).
- [x] T011 [US4] Add owner-scoped publication and rollback, gate retrieval in both vector providers, and test draft invisibility in backend/routes/projects.py and backend/providers/vectordb/ (FR-008, SC-004).
- [x] T012 [US4] Persist opt-in review drafts, expose consent and rejection, and exercise grounded/citation regressions in backend/tests/ (FR-009, SC-005).

## US5 — Incidents and integrations

- [x] T013 [US5] Add audited session revocation and channel pause; enforce at each entry point and add defensive containment tests in backend/security/ and backend/tests/ (FR-010, SC-005).
- [x] T014 [US5] Specify the provider-dependent CRM retry and reconciliation contract in contracts/operations.md (FR-012).

## Verification

- [x] T015 Refresh AGENTS.md, run migrations and focused fault tests, check WhatsApp bridge and deployment configuration, and record residual staged verification in quickstart.md.

Complete US1 storage before review or pause features. Run tests for each slice before marking completed. CRM provider activation and cloud fault drills require an authorized environment.



## Verification result

- Backend test suite and desktop/mobile browser regression passed.
- PostgreSQL 16 verification applied the feature migration and exercised concurrent inbound deduplication, recovery after a missed wake-up, stale claim fencing, hold after ambiguous send, omitted contact data, and knowledge rollback. A second migration exercise covered legacy duplicates and blocked-customer backfill.
- The test cluster used a lightweight text placeholder for the pre-existing vector column. The Azure recovery drill, live provider behavior, pgvector/Qdrant ranking on staging data, and cloud scale-out remain deployment verification.
