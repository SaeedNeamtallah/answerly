# Data model

- **Incoming message** retains the channel-scoped identifiers and durable generation state. An attempt lease is fenced by the generation timestamp. Done is committed with the outbound reply.
- **Outgoing message** has pending, leased, sending, sent, failed, uncertain or review states. A manual send may carry a caller-provided idempotency key scoped by conversation and agent.
- **Customer** keeps its existing channel identity. Profile fields are updated only when supplied by the channel.
- **Knowledge release** contains immutable membership for an owner-scoped project. The project points to one active release. Queries take one membership snapshot. Prior members must remain viable for rollback.
- **User** has a version counter for JWT invalidation. The value is signed at issuance and checked against the database on protected requests.
- **Integration** has a security pause independent of connection state and an opt-in review policy.

