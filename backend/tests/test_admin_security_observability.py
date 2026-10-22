"""Tests for admin console serialization of WhatsApp conversations and client IP security."""
import unittest
from datetime import datetime, timezone
from types import SimpleNamespace
from unittest.mock import patch

from backend.config import settings
from backend.database.models import Conversation, ConversationMessage
from backend.routes.admin_console import (
    AdminConversationResponse,
    AdminConversationMessageResponse,
    _serialize_admin_conversation,
)
from backend.security.client_ip import get_client_ip, get_optional_client_ip


class AdminSecurityObservabilityTests(unittest.TestCase):
    def test_whatsapp_conversation_serialization_without_bot_integration_id(self):
        conv = Conversation(
            id=101,
            owner_id=2,
            channel="whatsapp",
            bot_integration_id=None,
            whatsapp_integration_id=5,
            project_id=1,
            status="open",
            needs_human=False,
            last_error=None,
            last_message_at=datetime.now(timezone.utc),
            created_at=datetime.now(timezone.utc),
        )

        serialized = _serialize_admin_conversation(conv)
        self.assertIsInstance(serialized, AdminConversationResponse)
        self.assertEqual(serialized.id, 101)
        self.assertIsNone(serialized.bot_integration_id)
        self.assertEqual(serialized.whatsapp_integration_id, 5)

    def test_whatsapp_conversation_message_serialization(self):
        msg = ConversationMessage(
            id=202,
            owner_id=2,
            bot_integration_id=None,
            whatsapp_integration_id=5,
            conversation_id=101,
            sender_type="customer",
            text="Hello WhatsApp bot",
            answer_sources_json=None,
            retrieval_metadata_json=None,
            created_at=datetime.now(timezone.utc),
        )

        res = AdminConversationMessageResponse(
            id=int(msg.id),
            owner_id=int(msg.owner_id),
            bot_integration_id=int(msg.bot_integration_id) if msg.bot_integration_id is not None else None,
            whatsapp_integration_id=int(msg.whatsapp_integration_id) if getattr(msg, "whatsapp_integration_id", None) is not None else None,
            conversation_id=int(msg.conversation_id),
            sender_type=msg.sender_type,
            text=msg.text,
            answer_sources_json=msg.answer_sources_json,
            retrieval_metadata_json=msg.retrieval_metadata_json,
            created_at=msg.created_at,
        )

        self.assertEqual(res.id, 202)
        self.assertIsNone(res.bot_integration_id)
        self.assertEqual(res.whatsapp_integration_id, 5)

    def test_client_ip_rejects_spoofed_leftmost_ip_behind_trusted_proxy(self):
        request = SimpleNamespace(
            headers={"x-forwarded-for": "1.1.1.1, 203.0.113.9"},
            client=SimpleNamespace(host="127.0.0.1"),
        )
        with patch.object(settings, "security_trusted_proxy_ips", "127.0.0.1,::1"):
            extracted = get_optional_client_ip(request)
            self.assertEqual(extracted, "203.0.113.9")

    def test_client_ip_handles_multi_hop_with_internal_proxy(self):
        request = SimpleNamespace(
            headers={"x-forwarded-for": "8.8.8.8, 198.51.100.5, 10.0.0.2"},
            client=SimpleNamespace(host="127.0.0.1"),
        )
        with patch.object(settings, "security_trusted_proxy_ips", "127.0.0.1,::1"):
            extracted = get_optional_client_ip(request)
            # 10.0.0.2 is internal proxy hop, 198.51.100.5 is real client, 8.8.8.8 is spoofed
            self.assertEqual(extracted, "198.51.100.5")


if __name__ == "__main__":
    unittest.main()
