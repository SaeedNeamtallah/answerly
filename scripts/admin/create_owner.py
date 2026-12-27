"""Provision one operator through an explicit username and an interactive password."""

import argparse
import asyncio
from getpass import getpass

from sqlalchemy import func, select

from backend.database.connection import async_session_maker
from backend.database.models import User, UserAccountStatus, UserRole
from backend.services.auth_service import AuthService, SignupValidationError


async def provision(username: str, password: str, role: str) -> None:
    async with async_session_maker() as db:
        existing = await db.scalar(select(User.id).where(func.lower(User.username) == username.lower()))
        if existing is not None:
            raise SystemExit("The account already exists. Use the audited account recovery process.")
        db.add(User(
            username=username,
            hashed_password=AuthService._hash_password(password),
            role=role,
            status=UserAccountStatus.ACTIVE,
        ))
        await db.commit()
    print(f"Created operator {username}")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--username", required=True)
    parser.add_argument("--role", choices=[UserRole.PLATFORM_OWNER.value, "security_engineer"], default=UserRole.PLATFORM_OWNER.value)
    args = parser.parse_args()
    username = args.username.strip()
    if not username or len(username) > 150:
        parser.error("Provide a username between 1 and 150 characters.")
    if AuthService._normalize_username(username) in AuthService._get_reserved_service_account_usernames():
        parser.error("Username is reserved for a service account.")
    password = getpass("New operator password: ")
    if password != getpass("Confirm password: "):
        parser.error("Passwords do not match.")
    try:
        AuthService._validate_password(password)
    except SignupValidationError as exc:
        parser.error(str(exc))
    asyncio.run(provision(username, password, args.role))


if __name__ == "__main__":
    main()
