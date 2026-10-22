"""Telegram API service tests with mocked HTTP responses."""

import logging
import unittest
from unittest.mock import AsyncMock, patch

import httpx

from backend.services.telegram_api_service import TelegramAPIError, TelegramAPIService


class FakeResponse:
    def __init__(self, status_code=200, payload=None):
        self.status_code = status_code
        self._payload = payload if payload is not None else {"ok": True, "result": {}}

    def json(self):
        return self._payload


class FakeAsyncClient:
    def __init__(self, *args, response=None, error=None, calls=None, **kwargs):
        self.response = response or FakeResponse()
        self.error = error
        self.calls = calls if calls is not None else []

    async def __aenter__(self):
        return self

    async def __aexit__(self, exc_type, exc, tb):
        return False

    async def post(self, url, json=None):
        self.calls.append((url, json))
        if self.error:
            raise self.error
        return self.response


class TelegramAPIServiceTests(unittest.IsolatedAsyncioTestCase):
    def test_http_client_logs_are_not_info_level(self):
        self.assertGreaterEqual(logging.getLogger("httpx").level, logging.WARNING)
        self.assertGreaterEqual(logging.getLogger("httpcore").level, logging.WARNING)

    async def test_validate_token_returns_bot_identity(self):
        calls = []
        response = FakeResponse(payload={"ok": True, "result": {"id": 123, "username": "support_bot"}})

        with patch("backend.services.telegram_api_service.httpx.AsyncClient", lambda *a, **k: FakeAsyncClient(response=response, calls=calls)):
            result = await TelegramAPIService().validate_token("123:secret-token")

        self.assertEqual(result["telegram_bot_id"], "123")
        self.assertEqual(result["telegram_username"], "support_bot")
        self.assertIn("/bot123:secret-token/getMe", calls[0][0])

    async def test_set_webhook_and_send_message_use_expected_methods(self):
        calls = []

        with patch("backend.services.telegram_api_service.httpx.AsyncClient", lambda *a, **k: FakeAsyncClient(calls=calls)):
            service = TelegramAPIService()
            await service.set_webhook("123:secret", "https://example.test/webhook", secret_token="secret-header")
            await service.send_message("123:secret", "456", "hello")

        self.assertIn("/setWebhook", calls[0][0])
        self.assertEqual(calls[0][1]["url"], "https://example.test/webhook")
        self.assertFalse(calls[0][1]["drop_pending_updates"])
        self.assertEqual(calls[0][1]["secret_token"], "secret-header")
        self.assertIn("/sendMessage", calls[1][0])
        self.assertEqual(calls[1][1]["chat_id"], "456")

    async def test_get_webhook_info_returns_sanitized_payload(self):
        calls = []
        response = FakeResponse(
            payload={
                "ok": True,
                "result": {
                    "url": "https://example.test/webhook",
                    "pending_update_count": 2,
                    "last_error_message": "Connection timeout",
                },
            }
        )

        with patch("backend.services.telegram_api_service.httpx.AsyncClient", lambda *a, **k: FakeAsyncClient(response=response, calls=calls)):
            result = await TelegramAPIService().get_webhook_info("123:secret")

        self.assertIn("/getWebhookInfo", calls[0][0])
        self.assertEqual(result["url"], "https://example.test/webhook")
        self.assertEqual(result["pending_update_count"], 2)
        self.assertEqual(result["last_error_message"], "Connection timeout")

    async def test_errors_are_sanitized_and_do_not_include_token(self):
        token = "123:super-secret"

        with patch(
            "backend.services.telegram_api_service.httpx.AsyncClient",
            lambda *a, **k: FakeAsyncClient(error=httpx.ConnectError(f"failed {token}")),
        ):
            with self.assertRaises(TelegramAPIError) as ctx:
                await TelegramAPIService().validate_token(token)

        self.assertNotIn(token, str(ctx.exception))
        self.assertIn("unreachable", str(ctx.exception))


    async def test_send_message_with_parse_mode_html(self):
        calls = []
        with patch("backend.services.telegram_api_service.httpx.AsyncClient", lambda *a, **k: FakeAsyncClient(calls=calls)):
            service = TelegramAPIService()
            await service.send_message("123:secret", "456", "<b>Hello</b>", parse_mode="HTML")

        self.assertIn("/sendMessage", calls[0][0])
        self.assertEqual(calls[0][1]["chat_id"], "456")
        self.assertEqual(calls[0][1]["text"], "<b>Hello</b>")
        self.assertEqual(calls[0][1]["parse_mode"], "HTML")

    async def test_send_message_falls_back_to_plain_text_on_parse_error(self):
        calls = []
        attempt = 0

        class FailingFirstClient:
            async def __aenter__(self):
                return self
            async def __aexit__(self, exc_type, exc, tb):
                return False
            async def post(self, url, json=None):
                nonlocal attempt
                attempt += 1
                calls.append((url, json))
                if attempt == 1:
                    return FakeResponse(status_code=400, payload={"ok": False, "description": "Bad Request: can't parse entities"})
                return FakeResponse(status_code=200, payload={"ok": True, "result": {"message_id": 999}})

        with patch("backend.services.telegram_api_service.httpx.AsyncClient", lambda *a, **k: FailingFirstClient()):
            service = TelegramAPIService()
            result = await service.send_message("123:secret", "456", "*bold* text", parse_mode="HTML")

        self.assertEqual(len(calls), 2)
        # First call has parse_mode="HTML"
        self.assertEqual(calls[0][1]["parse_mode"], "HTML")
        # Second fallback call has no parse_mode and plain text
        self.assertNotIn("parse_mode", calls[1][1])
        self.assertEqual(calls[1][1]["text"], "bold text")
        self.assertEqual(result.get("message_id"), 999)


    async def test_send_message_blocks_negative_chat_id(self):
        service = TelegramAPIService()
        with self.assertRaises(TelegramAPIError) as ctx:
            await service.send_message("123:secret", "-100123456789", "hello group")
        self.assertIn("groups is disabled", str(ctx.exception))


if __name__ == "__main__":
    unittest.main()

