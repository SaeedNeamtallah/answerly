"""Reset a database user's password via interactive prompt, revoking existing sessions."""

import argparse
import asyncio
from getpass import getpass

from sqlalchemy import select

from backend.database.connection import async_session_maker
from backend.database.models import AuditLog, User
from backend.services.auth_service import AuthService, SignupValidationError


async def reset_user_password(username: str, password: str, reason: str) -> None:
    async with async_session_maker() as db:
        user = await db.scalar(select(User).where(User.username == username).with_for_update())
        if user is None:
            raise SystemExit(f"User '{username}' not found.")
        user.hashed_password = AuthService._hash_password(password)
        user.session_version = User.session_version + 1
        db.add(
            AuditLog(
                actor="cli",
                action="cli_reset_password",
                target_user_id=user.id,
                extra_metadata={"reason": reason},
            )
        )
        await db.commit()
    print(f"Password reset and sessions revoked for {username}")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--username", required=True)
    parser.add_argument("--reason", required=True)
    args = parser.parse_args()
    username = args.username.strip()
    reason = args.reason.strip()
    if not username or len(username) > 150:
        parser.error("Provide a username between 1 and 150 characters.")
    if not reason:
        parser.error("Provide a non-empty audit reason.")
    if AuthService._normalize_username(username) in AuthService._get_reserved_service_account_usernames():
        parser.error("Password for reserved service accounts cannot be reset here.")
    password = getpass("New password: ")
    if password != getpass("Confirm password: "):
        parser.error("Passwords do not match.")
    try:
        AuthService._validate_password(password)
    except SignupValidationError as exc:
        parser.error(str(exc))
    asyncio.run(reset_user_password(username, password, reason))


if __name__ == "__main__":
    main()
