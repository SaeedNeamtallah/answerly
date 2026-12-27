"""Add durable message deduplication and resilience state."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql


revision = "20261127_01"
down_revision = "b4a93309a816"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("users", sa.Column("session_version", sa.Integer(), nullable=False, server_default="0"))
    op.add_column("projects", sa.Column("active_knowledge_release_id", sa.Integer(), nullable=True))
    op.create_table(
        "knowledge_releases",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("project_id", sa.Integer(), sa.ForeignKey("projects.id", ondelete="CASCADE"), nullable=False),
        sa.Column("asset_ids", postgresql.JSONB(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_knowledge_releases_project_id", "knowledge_releases", ["project_id"])
    for table in ("bot_integrations", "whatsapp_integrations"):
        op.add_column(table, sa.Column("security_paused", sa.Boolean(), nullable=False, server_default=sa.false()))
        op.add_column(table, sa.Column("review_required", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.add_column("conversation_messages", sa.Column("operator_request_key", sa.String(128), nullable=True))
    op.add_column("whatsapp_customers", sa.Column("is_blocked", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.execute("""
        UPDATE whatsapp_customers AS customer SET is_blocked = TRUE
        WHERE EXISTS (
            SELECT 1 FROM conversations WHERE whatsapp_customer_id = customer.id AND status = 'blocked'
        )
    """)

    # Retain duplicate history, but discard its duplicate dedupe key and stop any undelivered generation.
    op.execute("""
        WITH ranked AS (
            SELECT id, ROW_NUMBER() OVER (message_group ORDER BY id) AS rank,
                COUNT(*) OVER message_group AS copies,
                BOOL_OR(retrieval_metadata_json ->> 'reply_generation_status' = 'done') OVER message_group AS replied
            FROM conversation_messages
            WHERE sender_type = 'customer' AND whatsapp_message_id IS NOT NULL
                AND whatsapp_integration_id IS NOT NULL AND whatsapp_customer_id IS NOT NULL
            WINDOW message_group AS (PARTITION BY whatsapp_integration_id, whatsapp_customer_id, whatsapp_message_id)
        )
        UPDATE conversation_messages AS m
        SET whatsapp_message_id = CASE WHEN ranked.rank > 1 THEN NULL ELSE m.whatsapp_message_id END,
            retrieval_metadata_json = jsonb_set(
                CASE WHEN jsonb_typeof(m.retrieval_metadata_json::jsonb) = 'object'
                    THEN m.retrieval_metadata_json::jsonb ELSE '{}'::jsonb END,
                '{reply_generation_status}', '"done"'::jsonb
            )::json
        FROM ranked WHERE m.id = ranked.id AND (ranked.rank > 1 OR (ranked.copies > 1 AND ranked.replied))
    """)
    op.create_index(
        "uq_whatsapp_customer_message", "conversation_messages",
        ["whatsapp_integration_id", "whatsapp_customer_id", "whatsapp_message_id"],
        unique=True, postgresql_where=sa.text("sender_type = 'customer'"),
    )
    op.create_index(
        "uq_conversation_operator_request", "conversation_messages",
        ["conversation_id", "agent_user_id", "operator_request_key"], unique=True,
    )
    op.execute("""
        CREATE INDEX ix_conversation_reply_recovery ON conversation_messages
        (id) WHERE sender_type = 'customer'
        AND retrieval_metadata_json ->> 'reply_generation_status' IN ('queued', 'processing')
    """)


def downgrade():
    op.drop_index("ix_conversation_reply_recovery", table_name="conversation_messages")
    op.drop_index("uq_conversation_operator_request", table_name="conversation_messages")
    op.drop_index("uq_whatsapp_customer_message", table_name="conversation_messages")
    op.drop_column("conversation_messages", "operator_request_key")
    op.drop_column("whatsapp_customers", "is_blocked")
    for table in ("whatsapp_integrations", "bot_integrations"):
        op.drop_column(table, "review_required")
        op.drop_column(table, "security_paused")
    op.drop_table("knowledge_releases")
    op.drop_column("projects", "active_knowledge_release_id")
    op.drop_column("users", "session_version")
