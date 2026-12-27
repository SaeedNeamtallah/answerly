# Operations contracts

- /health, /health/full return diagnostic body on 200 or 503. /health/live checks process availability.
- Channel webhook accepts repeat inbound IDs; accepted reply intent persists even if a wake-up cannot be published.
- Manual reply supports optional Idempotency-Key. Reuse with a changed payload is a conflict.
- Knowledge releases are owner-scoped. Draft assets stay invisible after the first publication until included in a release. Publishing and restoring a prior release are authorized operations.
- Review-mode drafts are visible in the existing conversation message resource and eligible for explicit approval or rejection.
- Session revocation and channel containment require existing privilege and ownership checks. Consult the incident runbook for upstream rotation.
- CRM adapter activation requires documented event mappings, stable external idempotency keys, transient/permanent/uncertain classification, retry limits, reconciliation, credentials and monitoring. No active adapter is configured.



## Activation and message resolution

- GET /projects/{id}/knowledge-releases lists the active ID and release history.
- POST /projects/{id}/knowledge-releases accepts asset_ids and expected_active_id. Use null for first publication. PUT /projects/{id}/knowledge-releases/{release_id}/active accepts expected_active_id and atomically activates an eligible prior release. A stale active ID returns 409.
- PUT /bot-integrations/{id}/policy and PUT /whatsapp-integrations/{id}/policy accept security_paused and review_required. Omitted fields preserve their current value.
- POST /conversations/{id}/messages/{message_id}/resolve accepts action. Approve or reject applies to review. Confirm_sent or dismiss applies to uncertain.
- POST /admin/users/{id}/revoke-sessions requires a reason and platform-owner access.
