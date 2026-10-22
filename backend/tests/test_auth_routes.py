"""Tests for auth routes, provider config access control, OAuth, and WhatsApp webhook security."""
import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from fastapi import HTTPException

from backend.config import settings
from backend.database.models import User, UserRole, UserAccountStatus, WhatsAppIntegration
from backend.routes import app_config, auth_oauth, whatsapp_webhook
from backend.routes.app_config import ProviderUpdate
from backend.routes.auth_oauth import GoogleLoginRequest
from backend.routes.whatsapp_webhook import WhatsAppStatusUpdate


class _FakeScalarResult:
    def __init__(self, value):
        self._value = value

    def first(self):
        return self._value

    def scalar_one_or_none(self):
        return self._value

    def scalars(self):
        return self


class _FakeDb:
    def __init__(self, user=None):
        self.user = user
        self.adds = []
        self.commits = 0

    async def execute(self, stmt):
        return _FakeScalarResult(self.user)

    def add(self, obj):
        self.adds.append(obj)

    async def commit(self):
        self.commits += 1

    async def refresh(self, obj):
        pass


class AuthRoutesAndSecurityTests(unittest.IsolatedAsyncioTestCase):
    async def test_update_providers_dependency_is_platform_owner(self):
        from fastapi.params import Depends as DependsParam
        from backend.security.auth import require_platform_owner_access
        import inspect

        sig = inspect.signature(app_config.update_providers)
        param = sig.parameters["_current_user"].default
        self.assertIsInstance(param, DependsParam)
        self.assertIs(param.dependency, require_platform_owner_access)

    async def test_google_login_rejects_unverified_email(self):
        db = _FakeDb()
        request = GoogleLoginRequest(token="unverified-token")

        fake_idinfo = {
            "sub": "google-123",
            "email": "user@example.com",
            "email_verified": False,
        }

        with patch("backend.routes.auth_oauth.OAuthService.verify_google_token", return_value=fake_idinfo):
            with self.assertRaises(HTTPException) as cm:
                await auth_oauth.google_login(request, db=db)
            self.assertEqual(cm.exception.status_code, 400)
            self.assertIn("email is not verified", cm.exception.detail)

    async def test_google_login_rejects_missing_email_verified(self):
        db = _FakeDb()
        request = GoogleLoginRequest(token="token-missing-verified")

        fake_idinfo = {
            "sub": "google-123",
            "email": "user@example.com",
        }

        with patch("backend.routes.auth_oauth.OAuthService.verify_google_token", return_value=fake_idinfo):
            with self.assertRaises(HTTPException) as cm:
                await auth_oauth.google_login(request, db=db)
            self.assertEqual(cm.exception.status_code, 400)
            self.assertIn("email is not verified", cm.exception.detail)

    async def test_google_login_accepts_verified_email(self):
        db = _FakeDb(user=User(id=1, username="testuser", email="user@example.com", role=UserRole.COMPANY_ADMIN.value, status=UserAccountStatus.ACTIVE.value))
        request = GoogleLoginRequest(token="valid-token")

        fake_idinfo = {
            "sub": "google-123",
            "email": "user@example.com",
            "email_verified": True,
        }

        with patch("backend.routes.auth_oauth.OAuthService.verify_google_token", return_value=fake_idinfo):
            response = await auth_oauth.google_login(request, db=db)
            self.assertIn("access_token", response)
            self.assertEqual(response["token_type"], "bearer")

    async def test_whatsapp_webhook_secret_enforcement(self):
        fake_req_no_secret = SimpleNamespace(headers={})
        fake_req_wrong_secret = SimpleNamespace(headers={"x-whatsapp-bridge-secret": "wrong-secret"})
        fake_req_valid_secret = SimpleNamespace(headers={"x-whatsapp-bridge-secret": "correct-bridge-secret"})

        with patch.object(settings, "whatsapp_webhook_secret", "correct-bridge-secret"):
            # Missing secret header -> 401
            with self.assertRaises(HTTPException) as cm:
                whatsapp_webhook._verify_bridge_secret(fake_req_no_secret)
            self.assertEqual(cm.exception.status_code, 401)

            # Wrong secret header -> 401
            with self.assertRaises(HTTPException) as cm:
                whatsapp_webhook._verify_bridge_secret(fake_req_wrong_secret)
            self.assertEqual(cm.exception.status_code, 401)

            # Correct secret -> allowed
            whatsapp_webhook._verify_bridge_secret(fake_req_valid_secret)

    async def test_whatsapp_webhook_secret_bypass_when_not_configured(self):
        fake_req_no_secret = SimpleNamespace(headers={})

        with patch.object(settings, "whatsapp_webhook_secret", ""):
            # Bypass when empty
            whatsapp_webhook._verify_bridge_secret(fake_req_no_secret)
            whatsapp_webhook._verify_bridge_secret(None)


if __name__ == "__main__":
    unittest.main()
