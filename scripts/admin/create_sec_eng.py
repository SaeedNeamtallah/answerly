"""Provision a security engineer operator through an explicit username and interactive password."""

import argparse
import asyncio
from getpass import getpass

from backend.services.auth_service import AuthService, SignupValidationError
from scripts.admin.create_owner import provision


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--username", required=True)
    args = parser.parse_args()
    username = args.username.strip()
    if not username or len(username) > 150:
        parser.error("Provide a username between 1 and 150 characters.")
    if AuthService._normalize_username(username) in AuthService._get_reserved_service_account_usernames():
        parser.error("Username is reserved for a service account.")
    password = getpass("New security engineer password: ")
    if password != getpass("Confirm password: "):
        parser.error("Passwords do not match.")
    try:
        AuthService._validate_password(password)
    except SignupValidationError as exc:
        parser.error(str(exc))
    asyncio.run(provision(username, password, "security_engineer"))


if __name__ == "__main__":
    main()
