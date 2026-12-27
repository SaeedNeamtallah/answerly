"""
Health Check Routes.
API endpoints for system health monitoring.
"""
import asyncio
import contextlib
import inspect
import logging
from pathlib import Path
from urllib.parse import urlparse

from fastapi import APIRouter, Request, Response
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from backend.celery_app import celery_app
from backend.config import settings
from backend.database.connection import async_session_maker, get_db
from backend.runtime_config import get_runtime_value
from backend.services.embedding_service import EmbeddingService
from backend.shared_config_paths import get_app_config_path, get_bot_config_path

router = APIRouter(tags=["Health"])
logger = logging.getLogger(__name__)


class HealthResponse(BaseModel):
    status: str
    database: str
    broker: str
    result_backend: str
    celery_worker: str
    shared_config: str
    vector_store: str
    llm_provider: str
    embedding_provider: str
    embedding_provider_health: str
    vector_db_provider: str


def _default_port_for_scheme(scheme: str) -> int | None:
    return {
        "amqp": 5672,
        "amqps": 5671,
        "redis": 6379,
        "rediss": 6380,
        "http": 80,
        "https": 443,
    }.get((scheme or "").lower())


async def _probe_tcp_endpoint(raw_url: str) -> str:
    try:
        if raw_url.startswith("path://"):
            path = Path(raw_url.replace("path://", "", 1)).expanduser()
            path.parent.mkdir(parents=True, exist_ok=True)
            return "connected"

        parsed = urlparse(raw_url)
        host = parsed.hostname
        port = parsed.port or _default_port_for_scheme(parsed.scheme)
        if not host or not port:
            return "disconnected"

        reader, writer = await asyncio.wait_for(
            asyncio.open_connection(host, port),
            timeout=2,
        )
        writer.close()
        await writer.wait_closed()
        return "connected"
    except Exception as exc:
        logger.debug("Health endpoint TCP probe failed (%s)", type(exc).__name__)
        return "disconnected"


async def _probe_celery_worker() -> str:
    def _ping_workers():
        inspector = celery_app.control.inspect(timeout=3.0)
        replies = inspector.ping() or {}
        if replies:
            return replies

        # Fallback for environments where inspect ping is flaky but workers are alive.
        stats = inspector.stats() or {}
        return stats

    try:
        replies = await asyncio.wait_for(asyncio.to_thread(_ping_workers), timeout=6)
        return "connected" if replies else "disconnected"
    except Exception as exc:
        logger.debug("Celery worker health probe failed: %s", exc)
        return "disconnected"


async def _probe_celery_worker_deep() -> str:
    """Run the deeper worker probe used by /health/full for internal monitoring."""
    return await _probe_celery_worker()


async def _probe_shared_config() -> str:
    try:
        app_config_path = get_app_config_path()
        bot_config_path = get_bot_config_path()
        app_config_path.parent.mkdir(parents=True, exist_ok=True)
        bot_config_path.parent.mkdir(parents=True, exist_ok=True)
        return "ready"
    except Exception as exc:
        logger.debug("Shared config health probe failed: %s", exc)
        return "unavailable"


async def _probe_vector_store(database_status: str) -> str:
    if settings.vector_db_provider == "qdrant":
        return await _probe_tcp_endpoint(settings.qdrant_url)
    return "connected" if database_status == "connected" else "disconnected"


async def _probe_embedding_provider() -> str:
    try:
        service = EmbeddingService()
        ok = await asyncio.wait_for(service.health_check(), timeout=35)
        return "connected" if ok else "disconnected"
    except Exception as exc:
        logger.warning("Embedding provider health probe failed: %s", exc)
        return "disconnected"


def _get_db_dependency_override(request: Request | None):
    if request is None:
        return None
    app = request.scope.get("app")
    overrides = getattr(app, "dependency_overrides", None)
    if not overrides:
        return None
    return overrides.get(get_db)


async def _ping_database_session(session: AsyncSession) -> str:
    try:
        await asyncio.wait_for(session.execute(text("SELECT 1")), timeout=2)
        return "connected"
    except Exception as exc:
        logger.debug("Database health probe failed: %s", exc)
        try:
            await session.rollback()
        except Exception:
            pass
        return "disconnected"


async def _probe_database(
    db: AsyncSession | None = None,
    db_override=None,
) -> str:
    """Ping the database with a short-lived session released before external probes."""
    if db is not None:
        return await _ping_database_session(db)

    if db_override is not None:
        if inspect.isasyncgenfunction(db_override):
            async with contextlib.asynccontextmanager(db_override)() as session:
                return await _ping_database_session(session)
        if inspect.isgeneratorfunction(db_override):
            with contextlib.contextmanager(db_override)() as session:
                return await _ping_database_session(session)
        result = db_override()
        if inspect.isawaitable(result):
            result = await result
        if inspect.isasyncgen(result):
            try:
                session = await result.__anext__()
                status = await _ping_database_session(session)
                try:
                    await result.__anext__()
                except StopAsyncIteration:
                    pass
                return status
            finally:
                await result.aclose()
        return await _ping_database_session(result)

    try:
        async with async_session_maker() as session:
            return await _ping_database_session(session)
    except Exception as exc:
        logger.debug("Database health probe failed: %s", exc)
        return "disconnected"


async def _build_health_response(
    db: AsyncSession | None = None,
    include_deep_checks: bool = False,
    *,
    db_override=None,
) -> dict:
    """Build a fast readiness response and optionally run the deeper Celery worker probe."""
    db_status = await _probe_database(db=db, db_override=db_override)

    broker_status, result_backend_status, shared_config_status, vector_store_status = (
        await asyncio.gather(
            _probe_tcp_endpoint(settings.celery_broker_url),
            _probe_tcp_endpoint(settings.celery_result_backend),
            _probe_shared_config(),
            _probe_vector_store(db_status),
        )
    )
    if include_deep_checks and broker_status == "connected":
        celery_worker_status, embedding_provider_health = await asyncio.gather(
            _probe_celery_worker_deep(),
            _probe_embedding_provider(),
        )
    else:
        # Keep the default health path fast so UI discovery does not wait on worker inspection.
        celery_worker_status = "skipped"
        embedding_provider_health = "skipped"

    overall_status = "healthy"
    if not all(
        (
            db_status == "connected",
            broker_status == "connected",
            result_backend_status == "connected",
            shared_config_status == "ready",
            vector_store_status == "connected",
            not include_deep_checks or celery_worker_status == "connected",
        )
    ):
        overall_status = "unhealthy"

    return {
        "status": overall_status,
        "database": db_status,
        "broker": broker_status,
        "result_backend": result_backend_status,
        "celery_worker": celery_worker_status,
        "shared_config": shared_config_status,
        "vector_store": vector_store_status,
        "llm_provider": get_runtime_value("llm_provider", settings.llm_provider),
        "embedding_provider": get_runtime_value("embedding_provider", settings.embedding_provider),
        "embedding_provider_health": embedding_provider_health,
        "vector_db_provider": get_runtime_value("vector_db_provider", settings.vector_db_provider),
    }


async def health_check(
    response: Response,
    db: AsyncSession | None = None,
    *,
    request: Request | None = None,
):
    """Fast readiness check used by UI startup and API discovery."""
    health = await _build_health_response(
        db=db,
        include_deep_checks=False,
        db_override=_get_db_dependency_override(request),
    )
    if health["status"] == "unhealthy":
        response.status_code = 503
    return health


@router.get("/health", response_model=HealthResponse, name="health_check")
async def _health_check_route(response: Response, request: Request):
    """Fast readiness check used by UI startup and API discovery."""
    return await health_check(response=response, request=request)


@router.get("/health/live")
async def health_live():
    return {"status": "alive"}


async def health_check_full(
    response: Response,
    db: AsyncSession | None = None,
    *,
    request: Request | None = None,
):
    """Deeper health check for internal monitoring and diagnostics."""
    health = await _build_health_response(
        db=db,
        include_deep_checks=True,
        db_override=_get_db_dependency_override(request),
    )
    if health["status"] == "unhealthy":
        response.status_code = 503
    return health


@router.get("/health/full", response_model=HealthResponse, name="health_check_full")
async def _health_check_full_route(response: Response, request: Request):
    """Deeper health check for internal monitoring and diagnostics."""
    return await health_check_full(response=response, request=request)


@router.get("/")
async def root():
    """Root endpoint."""
    return {
        "name": settings.api_title,
        "version": settings.api_version,
        "docs": "/docs",
        "health": "/health",
    }
