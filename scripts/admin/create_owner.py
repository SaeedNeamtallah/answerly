import asyncio
from sqlalchemy import select
from backend.services.auth_service import AuthService
from backend.database.connection import async_session_maker
from backend.database.models import User, UserRole, UserAccountStatus

async def setup_accounts():
    async with async_session_maker() as db:
        accounts = [
            ("ownersaeed", "SaeedOwnerSecure2026!", UserRole.PLATFORM_OWNER.value),
            ("OWNERSAEED", "SaeedOwnerSecure2026!", UserRole.PLATFORM_OWNER.value),
            ("securitysaeed", "SaeedSecuritySecure2026!", "security_engineer"),
        ]
        for uname, pwd, role in accounts:
            result = await db.execute(select(User).where(User.username == uname))
            user = result.scalar_one_or_none()
            if user:
                user.hashed_password = AuthService._hash_password(pwd)
                user.role = role
                user.status = UserAccountStatus.ACTIVE
                print(f"Updated password and role for {uname}")
            else:
                user = User(
                    username=uname,
                    email=f"{uname.lower()}@ragmind.internal",
                    hashed_password=AuthService._hash_password(pwd),
                    role=role,
                    status=UserAccountStatus.ACTIVE,
                    company_name="RAGMind Operations",
                )
                db.add(user)
                print(f"Created user {uname}")
        await db.commit()

if __name__ == "__main__":
    asyncio.run(setup_accounts())

