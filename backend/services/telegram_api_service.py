"""Small Telegram Bot API client that never logs bot tokens."""
from __future__ import annotations

import logging
from typing import Any

import httpx

logger = logging.getLogger(__name__)

logging.getLogger("httpx").setLevel(logging.WARNING)
logging.getLogger("httpcore").setLevel(logging.WARNING)


class TelegramAPIError(RuntimeError):
    """Sanitized Telegram API failure with a delivery disposition."""

    def __init__(self, message: str, *, disposition: str = "uncertain", parse_rejected: bool = False, retry_after: int = 0):
        super().__init__(message)
        self.disposition = disposition
        self.parse_rejected = parse_rejected
        self.retry_after = retry_after


class TelegramAPIService:
    """Wrapper around Telegram Bot API methods used by product integrations."""

    base_url = "https://api.telegram.org"

    def __init__(self, timeout_seconds: float = 15.0):
        self.timeout_seconds = timeout_seconds

    async def _post(self, token: str, method: str, payload: dict[str, Any] | None = None) -> dict[str, Any]:
        clean_token = str(token or "").strip()
        if not clean_token:
            raise TelegramAPIError("Telegram bot token is required", disposition="failed")

        url = f"{self.base_url}/bot{clean_token}/{method}"
        try:
            async with httpx.AsyncClient(timeout=self.timeout_seconds) as client:
                response = await client.post(url, json=payload or {})
        except (httpx.ConnectError, httpx.ConnectTimeout, httpx.PoolTimeout):
            raise TelegramAPIError("Telegram API is unreachable before sending", disposition="retry") from None
        except httpx.HTTPError:
            raise TelegramAPIError("Telegram request has an unknown outcome") from None

        try:
            data = response.json()
        except ValueError as exc:
            raise TelegramAPIError("Telegram API returned an invalid response") from exc

        if not isinstance(data, dict):
            raise TelegramAPIError("Telegram API returned an invalid response")
        if response.status_code >= 400 or not data.get("ok"):
            code = data.get("error_code") or response.status_code
            description = str(data.get("description") or "").lower()
            disposition = "retry" if code == 429 else "failed" if code in {400, 401, 403, 404} else "uncertain"
            parameters = data.get("parameters")
            retry_after = parameters.get("retry_after", 0) if isinstance(parameters, dict) else 0
            raise TelegramAPIError(
                "Telegram API rejected the request",
                disposition=disposition,
                parse_rejected=code == 400 and "can't parse entities" in description,
                retry_after=retry_after if isinstance(retry_after, int) else 0,
            )

        return data

    async def validate_token(self, token: str) -> dict[str, Any]:
        data = await self._post(token, "getMe")
        result = data.get("result") or {}
        bot_id = result.get("id")
        if bot_id is None:
            raise TelegramAPIError("Telegram token validation failed")
        return {
            "telegram_bot_id": str(bot_id),
            "telegram_username": result.get("username"),
            "first_name": result.get("first_name"),
        }

    async def set_webhook(
        self,
        token: str,
        webhook_url: str,
        *,
        drop_pending_updates: bool = False,
        secret_token: str | None = None,
    ) -> None:
        clean_url = str(webhook_url or "").strip()
        if not clean_url:
            raise TelegramAPIError("Webhook URL is required")
        payload: dict[str, Any] = {
            "url": clean_url,
            "drop_pending_updates": bool(drop_pending_updates),
        }
        if secret_token:
            payload["secret_token"] = str(secret_token)
        await self._post(
            token,
            "setWebhook",
            payload,
        )

    async def delete_webhook(self, token: str) -> None:
        await self._post(token, "deleteWebhook", {"drop_pending_updates": False})

    async def get_webhook_info(self, token: str) -> dict[str, Any]:
        data = await self._post(token, "getWebhookInfo")
        result = data.get("result")
        if not isinstance(result, dict):
            raise TelegramAPIError("Telegram webhook info is unavailable")
        return {
            "url": result.get("url"),
            "pending_update_count": int(result.get("pending_update_count") or 0),
            "last_error_date": result.get("last_error_date"),
            "last_error_message": result.get("last_error_message"),
            "max_connections": result.get("max_connections"),
            "ip_address": result.get("ip_address"),
        }

    async def send_message(
        self,
        token: str,
        chat_id: str,
        text: str,
        *,
        parse_mode: str | None = None,
    ) -> dict[str, Any]:
        clean_text = str(text or "").strip()
        if not clean_text:
            raise TelegramAPIError("Message text is required")
        if str(chat_id).startswith("-"):
            raise TelegramAPIError("Sending messages to Telegram groups is disabled")
        payload: dict[str, Any] = {
            "chat_id": str(chat_id),
            "text": clean_text[:4096],
            "disable_web_page_preview": True,
        }
        if parse_mode:
            payload["parse_mode"] = parse_mode

        try:
            data = await self._post(token, "sendMessage", payload)
            return data.get("result") or {}
        except TelegramAPIError as exc:
            if parse_mode and exc.parse_rejected:
                from backend.services.channel_formatter import strip_markdown
                logger.warning(
                    "Telegram message sending with parse_mode=%s failed, falling back to plain text: %s",
                    parse_mode,
                    exc,
                )
                fallback_payload: dict[str, Any] = {
                    "chat_id": str(chat_id),
                    "text": strip_markdown(clean_text)[:4096],
                    "disable_web_page_preview": True,
                }
                data = await self._post(token, "sendMessage", fallback_payload)
                return data.get("result") or {}
            raise

