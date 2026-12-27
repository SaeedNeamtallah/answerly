"""Regression tests for WhatsApp outbox delivery and recovery."""

import unittest
from datetime import datetime, timezone, timedelta
from unittest.mock import AsyncMock, patch, MagicMock

from backend.database.models import ConversationMessage, WhatsAppIntegration, Conversation
from backend.tasks import whatsapp_outbox
from backend.tasks.whatsapp_outbox import _deliver_pending_messages
from backend.services.whatsapp_integration_service import WhatsAppIntegrationError

class _FakeScalarResult:
    def __init__(self, items):
        self.result = items

    def scalars(self):
        return self

    def all(self):
        return self.result

    def scalar_one_or_none(self):
        return self.result[0] if self.result else None

class _FakeDb:
    def __init__(self, items=None):
        self._items = items or []
        self.commits = 0

    async def execute(self, stmt):
        return _FakeScalarResult(self._items)

    async def get(self, model, ident):
        if model.__name__ == "WhatsAppIntegration":
            return getattr(self, "integration", None)
        if model.__name__ == "WhatsAppCustomer":
            return getattr(self, "customer", None)
        return None

    async def commit(self):
        self.commits += 1

class WhatsAppOutboxTests(unittest.IsolatedAsyncioTestCase):
    async def test_deliver_pending_messages_success(self):
        integration = WhatsAppIntegration(id=1, session_id="sess-1", status="connected")
        conversation = Conversation(id=10, whatsapp_integration_id=1, whatsapp_customer_id=100)
        message = ConversationMessage(
            id=100,
            conversation_id=10,
            whatsapp_integration_id=1,
            whatsapp_customer_id=100,
            delivery_status="pending",
            text="Hello there",
            conversation=conversation
        )
        # Mock lazy loading properties
        message.conversation.whatsapp_integration = integration
        customer = MagicMock(phone_number="1234567890", is_blocked=False)
        message.conversation.whatsapp_customer = customer

        db = _FakeDb(items=[message])
        db.integration = integration
        db.customer = customer
        
        mock_response = MagicMock()
        mock_response.status_code = 200
        mock_response.json.return_value = {}

        with patch("backend.tasks.whatsapp_outbox.httpx.AsyncClient") as mock_client:
            mock_post = AsyncMock(return_value=mock_response)
            mock_client.return_value.__aenter__.return_value.post = mock_post
            
            await _deliver_pending_messages(db)
            
            self.assertEqual(message.delivery_status, "sent")
            self.assertEqual(db.commits, 3)  # lease, sending, confirmed completion
            mock_post.assert_called_once()

    async def test_deliver_pending_messages_bridge_failure_triggers_backoff(self):
        integration = WhatsAppIntegration(id=1, session_id="sess-1", status="connected")
        conversation = Conversation(id=10, whatsapp_integration_id=1, whatsapp_customer_id=100)
        message = ConversationMessage(
            id=100,
            conversation_id=10,
            whatsapp_integration_id=1,
            whatsapp_customer_id=100,
            delivery_status="pending",
            delivery_attempts=0,
            text="Hello there",
            conversation=conversation
        )
        message.conversation.whatsapp_integration = integration
        customer = MagicMock(phone_number="1234567890", is_blocked=False)
        message.conversation.whatsapp_customer = customer

        db = _FakeDb(items=[message])
        db.integration = integration
        db.customer = customer
        
        from httpx import ConnectError

        with patch("backend.tasks.whatsapp_outbox.httpx.AsyncClient") as mock_client:
            mock_post = AsyncMock(side_effect=ConnectError("Connection refused"))
            mock_client.return_value.__aenter__.return_value.post = mock_post
            
            await _deliver_pending_messages(db)
            
            self.assertEqual(message.delivery_status, "pending")
            self.assertEqual(message.delivery_attempts, 1)
            self.assertIsNotNone(message.delivery_next_attempt_at)

    async def test_deliver_pending_messages_defers_in_production_without_bridge_secret(self):
        integration = WhatsAppIntegration(id=1, session_id="sess-1", status="connected")
        conversation = Conversation(id=10, whatsapp_integration_id=1, whatsapp_customer_id=100)
        message = ConversationMessage(
            id=100,
            conversation_id=10,
            whatsapp_integration_id=1,
            whatsapp_customer_id=100,
            delivery_status="pending",
            delivery_attempts=0,
            text="Hello there",
            conversation=conversation,
        )
        customer = MagicMock(phone_number="1234567890", is_blocked=False)
        db = _FakeDb(items=[message])
        db.integration = integration
        db.customer = customer

        with (
            patch.object(whatsapp_outbox.settings, "environment", "production"),
            patch.object(whatsapp_outbox.settings, "whatsapp_webhook_secret", ""),
            patch("backend.tasks.whatsapp_outbox.httpx.AsyncClient") as mock_client,
        ):
            await _deliver_pending_messages(db)
            mock_client.return_value.__aenter__.return_value.post.assert_not_called()

        self.assertEqual(message.delivery_status, "pending")
        self.assertIsNone(message.delivery_claimed_at)
        self.assertIsNotNone(message.delivery_next_attempt_at)
        self.assertEqual(message.delivery_attempts, 0)

if __name__ == "__main__":
    unittest.main()
