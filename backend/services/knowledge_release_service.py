"""Project-scoped publication of immutable document membership snapshots."""

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.database.models import Asset, Chunk, KnowledgeRelease, Project


class KnowledgeConflict(ValueError):
    pass


async def owned_project(db: AsyncSession, owner_id: int, project_id: int, *, lock: bool = False) -> Project | None:
    stmt = select(Project).where(Project.id == project_id, Project.owner_id == owner_id)
    if lock:
        stmt = stmt.with_for_update().execution_options(populate_existing=True)
    return (await db.execute(stmt)).scalar_one_or_none()


async def get_active_assets(db: AsyncSession, owner_id: int, project_id: int) -> list[int] | None:
    stmt = (
        select(Project.active_knowledge_release_id, KnowledgeRelease.asset_ids)
        .outerjoin(
            KnowledgeRelease,
            (KnowledgeRelease.id == Project.active_knowledge_release_id) & (KnowledgeRelease.project_id == Project.id),
        )
        .where(Project.id == project_id, Project.owner_id == owner_id)
    )
    record = (await db.execute(stmt)).one_or_none()
    if record is None:
        return []
    release_id, asset_ids = record
    return None if release_id is None else list(asset_ids or [])


async def list_releases(db: AsyncSession, project: Project) -> list[KnowledgeRelease]:
    result = await db.scalars(
        select(KnowledgeRelease).where(KnowledgeRelease.project_id == project.id).order_by(KnowledgeRelease.id.desc())
    )
    return list(result.all())


async def activate_release(
    db: AsyncSession, project: Project, expected_active_id: int | None,
    *, asset_ids: list[int] | None = None, release_id: int | None = None,
) -> KnowledgeRelease:
    if project.active_knowledge_release_id != expected_active_id:
        raise KnowledgeConflict("The active release changed. Reload it and try again")
    release = None
    if release_id is not None:
        release = (await db.execute(select(KnowledgeRelease).where(
            KnowledgeRelease.project_id == project.id, KnowledgeRelease.id == release_id,
        ))).scalar_one_or_none()
        if release is None:
            raise KnowledgeConflict("Knowledge release not found")
        asset_ids = release.asset_ids

    ids = sorted(set(asset_ids or []))
    if not ids:
        raise KnowledgeConflict("A release must contain an indexed document")
    ready = set((await db.scalars(
        select(Asset.id).where(
            Asset.project_id == project.id, Asset.id.in_(ids), Asset.status == "completed",
            select(Chunk.id).where(Chunk.asset_id == Asset.id, Chunk.project_id == project.id).exists(),
        )
    )).all())
    if ready != set(ids):
        raise KnowledgeConflict("Every document must belong to this project and finish processing")

    if release is None:
        release = KnowledgeRelease(project_id=project.id, asset_ids=ids)
        db.add(release)
        await db.flush()
    project.active_knowledge_release_id = release.id
    await db.commit()
    await db.refresh(release)
    return release


async def protect_published_asset(db: AsyncSession, owner_id: int, project_id: int, asset_id: int) -> None:
    """Serialize deletion with publication. Rollback releases still need their assets."""
    if await owned_project(db, owner_id, project_id, lock=True) is None:
        return
    published = await db.scalar(select(KnowledgeRelease.id).where(
        KnowledgeRelease.project_id == project_id,
        KnowledgeRelease.asset_ids.contains([asset_id]),
    ).limit(1))
    if published is not None:
        raise KnowledgeConflict("This document is part of a published knowledge release")
