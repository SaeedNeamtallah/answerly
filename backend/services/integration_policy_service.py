"""Owner-scoped controls for incident containment and message review."""

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict
from sqlalchemy import select

from backend.database.models import AuditLog


class IntegrationPolicy(BaseModel):
    model_config = ConfigDict(extra="forbid")

    security_paused: bool | None = None
    review_required: bool | None = None


async def set_integration_policy(db, model, user, integration_id: int, policy: IntegrationPolicy):
    integration = await db.scalar(select(model).where(
        model.id == integration_id, model.owner_id == user.id,
    ).with_for_update())
    if integration is None:
        raise HTTPException(status_code=404, detail="Integration not found")
    changes = {}
    for field, value in policy.model_dump(exclude_none=True).items():
        if value != getattr(integration, field):
            setattr(integration, field, value)
            changes[field] = value
    if changes:
        db.add(AuditLog(
            actor_id=user.id, actor=user.username[:64], action="update_integration_policy",
            target=integration_id, extra_metadata={"integration": model.__tablename__, "changes": changes},
        ))
    await db.commit()
    await db.refresh(integration)
    return integration
