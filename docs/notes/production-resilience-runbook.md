# Production resilience runbook

## Rollout and PostgreSQL recovery

1. Record an approved RPO and RTO, the current Alembic revision, and a restore point. Existing Azure settings retain seven days of backups with geo-redundancy for supported servers. Confirm the live instance configuration in Azure.
2. Stop old workers and Beat before the migration and prevent channel traffic from reaching an old API revision during rollout. The migration adds a PostgreSQL unique index and normalizes legacy duplicate WhatsApp message IDs while keeping the rows. Allow time for the index and row changes on a populated database.
3. Apply the migration and bring up the API, workers, and one Beat. Use /health/live for process liveness, /health for readiness, and /health/full to verify worker availability. /health/full also reports embedding diagnostics. A provider outage stays visible without removing all API replicas from service.
4. Enable PostgreSQL HA only on an approved eligible General Purpose SKU and region. Use the deployment script's PostgresHighAvailability parameter with SameZone or ZoneRedundant and a compatible PostgresHaSku. Record budget approval and verify the standby. HA does not recover previous logical data.
5. For recovery from data loss or corruption, restore to a separate Flexible Server at the selected UTC point in time. Confirm the expected snapshot, roles, permissions, migration head, and vector extension. Verify representative tenant queries and the matching Azure Files data. If Qdrant is in use, restore or rebuild compatible vector state before reopening reads.
6. Keep outbound workers paused on the restored database. Compare its pending and uncertain records to provider and operator evidence. A database rewind can resurrect a reply already delivered externally. Resolve or hold uncertain records before replay. Preserve the original server and record the prior connection setting.
7. Only after verification, switch application credentials to the restored endpoint and recheck health and tenant isolation. Resume a limited worker rollout and monitor message delivery. Record measured recovery time and data loss. Roll back the connection change if the new target fails verification.

[Azure PostgreSQL continuity](https://learn.microsoft.com/en-us/azure/postgresql/backup-restore/concepts-business-continuity) · [Azure PostgreSQL HA](https://learn.microsoft.com/en-us/azure/postgresql/flexible-server/how-to-configure-high-availability)

## Message processing

- Queue publication is a wake-up. The saved inbox state remains the authority. Beat checks accepted and stale reply work every 15 seconds and throttles redispatch for the same pending message to about a minute. A stale processing claim uses the channel-specific claim timeout.
- Review messages and confirm or dismiss uncertain delivery from the conversation thread. Before marking a message delivered, verify with channel or customer evidence. If a replacement is needed, intentionally create a distinct manual reply.
- A worker can recover an expired lease. A stale send or ambiguous network response is held for review because it may already have been accepted. Keep old outbox workers offline during migration and recovery.
- The WhatsApp bridge shares WHATSAPP_WEBHOOK_SECRET with FastAPI in production. Keep the WHATSAPP_SESSION_DIR volume persistent across bridge restarts. The bridge saves inbound callbacks in its .inbound-queue subdirectory and retries with the same message ID until FastAPI acknowledges them. A disconnected integration returns 503 so its pending callbacks can wait for reconnection. Paused integrations continue to ignore inbound messages. The queue contains customer messages. Protect the volume and check its available space and pending file age during a prolonged outage.
- A successful document upload returns the saved asset even if the first Celery publish fails. A Beat sweep runs every 30 seconds to redispatch assets that have been in `uploaded` for at least a minute. Each asset waits five minutes between sweep attempts. Check Beat, the broker and the file-processing worker if uploads remain in that state.
- The Azure worker rules watch the default and file_processing Redis lists. Test each backlog independently, observe replicas and drain, and account for prefetched tasks. Keep one Beat and compare database connections and provider quotas to concurrency and the replica cap.

## Incident containment

1. Record the incident, assign an owner, preserve redacted evidence, and determine the affected account and integration.
2. Have the company account pause its affected integration with PUT /bot-integrations/{id}/policy or PUT /whatsapp-integrations/{id}/policy and security_paused=true. Already-dispatched requests may still complete. New paused inbound events are ignored. Accepted work waits until deliberate resumption.
3. A platform owner can call POST /admin/users/{id}/revoke-sessions with a reason. Recover the account and rotate affected upstream credentials using the provider's controls. Revocation is recorded in the audit log. A signing-key compromise needs a global signer rotation.
4. Block or recover any historic account created with a published default password. Provision new operators with python -m scripts.admin.create_owner --username <name> and use the hidden password prompt. Plan remediation of secrets visible in Git history with the repository owner.
5. Verify tenant isolation, current session rejection, and expected channel delivery in staging. Resume only once the affected credentials and queued state are verified.

[NIST incident response](https://csrc.nist.gov/pubs/sp/800/61/r3/final)

## Models and knowledge releases

- Set LLM_FALLBACK_PROVIDER only for an approved provider with suitable credentials. LLM_ECONOMY_PROVIDER applies when callers leave model selection open. Each model-generation request has a total deadline. The circuit breaker and optional exact answer cache are process-local. ANSWER_CACHE_TTL_SECONDS defaults to zero.
- Existing projects use legacy search before the first publication. For versioned operation, publish a baseline release of current documents before uploading replacements. Upload and process draft assets, then publish a full membership list with the last active release ID. Use the activate operation with the same optimistic check to roll back. Published assets are protected while release history references them.
- Enable review_required with the integration policy endpoint to hold future bot replies. Staff can read the draft and its sources, then approve or reject it. Deterministic regression cases cover routing and admitted evidence in Arabic and English. Evaluate representative real model responses with human-labelled data before allowing unattended operation in higher-risk domains.
