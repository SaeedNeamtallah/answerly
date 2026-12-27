from types import SimpleNamespace
from unittest.mock import AsyncMock

import httpx
import pytest
from fastapi import FastAPI, Response

from backend.routes import health


@pytest.mark.asyncio
@pytest.mark.parametrize("deep", [False, True])
async def test_database_failure_changes_readiness_not_liveness(monkeypatch, deep):
    monkeypatch.setattr(health, "_probe_tcp_endpoint", AsyncMock(return_value="connected"))
    monkeypatch.setattr(health, "_probe_shared_config", AsyncMock(return_value="ready"))
    monkeypatch.setattr(health, "_probe_vector_store", AsyncMock(return_value="connected"))
    monkeypatch.setattr(health, "_probe_celery_worker_deep", AsyncMock(return_value="connected"))
    monkeypatch.setattr(health, "_probe_embedding_provider", AsyncMock(return_value="connected"))
    db = SimpleNamespace(execute=AsyncMock(side_effect=ConnectionError()))
    response = Response()
    endpoint = health.health_check_full if deep else health.health_check
    payload = await endpoint(response=response, db=db)
    assert payload["database"] == "disconnected"
    assert response.status_code == 503
    assert await health.health_live() == {"status": "alive"}


@pytest.mark.asyncio
async def test_deep_check_detects_missing_worker(monkeypatch):
    monkeypatch.setattr(health, "_probe_tcp_endpoint", AsyncMock(return_value="connected"))
    monkeypatch.setattr(health, "_probe_shared_config", AsyncMock(return_value="ready"))
    monkeypatch.setattr(health, "_probe_vector_store", AsyncMock(return_value="connected"))
    monkeypatch.setattr(health, "_probe_celery_worker_deep", AsyncMock(return_value="disconnected"))
    monkeypatch.setattr(health, "_probe_embedding_provider", AsyncMock(return_value="connected"))
    db = SimpleNamespace(execute=AsyncMock())
    response = Response()
    assert (await health.health_check_full(response=response, db=db))["celery_worker"] == "disconnected"
    assert response.status_code == 503
    shallow = Response()
    await health.health_check(response=shallow, db=db)
    assert shallow.status_code == 200


@pytest.mark.asyncio
async def test_health_dependency_teardown_rolls_back_aborted_session_and_returns_503(monkeypatch):
    monkeypatch.setattr(health, "_probe_tcp_endpoint", AsyncMock(return_value="connected"))
    monkeypatch.setattr(health, "_probe_shared_config", AsyncMock(return_value="ready"))
    monkeypatch.setattr(health, "_probe_vector_store", AsyncMock(return_value="connected"))
    monkeypatch.setattr(health, "_probe_celery_worker_deep", AsyncMock(return_value="connected"))
    monkeypatch.setattr(health, "_probe_embedding_provider", AsyncMock(return_value="connected"))

    class _AbortedSession:
        def __init__(self):
            self.aborted = False

        async def execute(self, *_args, **_kwargs):
            self.aborted = True
            raise ConnectionError("db lost")

        async def rollback(self):
            self.aborted = False

        async def commit(self):
            if self.aborted:
                raise RuntimeError("PendingRollbackError")

    async def fake_get_db():
        session = _AbortedSession()
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise

    app = FastAPI()
    app.include_router(health.router)
    app.dependency_overrides[health.get_db] = fake_get_db

    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="http://test",
    ) as client:
        for path in ("/health", "/health/full"):
            resp = await client.get(path)
            assert resp.status_code == 503
            assert resp.json()["database"] == "disconnected"


def test_health_routes_do_not_depend_on_get_db():
    routes_by_path = {
        getattr(route, "path", None): route for route in health.router.routes
    }
    for path in ("/health", "/health/full"):
        route = routes_by_path[path]
        dep_calls = [dep.call for dep in route.dependant.dependencies]
        assert health.get_db not in dep_calls
        assert dep_calls == []

    app = FastAPI()
    app.include_router(health.router)
    schema = app.openapi()
    for path in ("/health", "/health/full"):
        assert "parameters" not in schema["paths"][path]["get"]


@pytest.mark.asyncio
async def test_health_full_releases_db_session_before_external_and_deep_probes(monkeypatch):
    state = {"entered": 0, "open": 0, "exited": 0, "executed": 0, "probes_ran": []}

    class _TrackingSession:
        async def execute(self, *_args, **_kwargs):
            assert state["open"] == 1
            state["executed"] += 1

        async def rollback(self):
            pass

    class _TrackingSessionContext:
        async def __aenter__(self):
            state["entered"] += 1
            state["open"] += 1
            return _TrackingSession()

        async def __aexit__(self, exc_type, exc, tb):
            state["open"] -= 1
            state["exited"] += 1
            return False

    monkeypatch.setattr(health, "async_session_maker", lambda: _TrackingSessionContext())

    def _make_probe(name: str, result: str):
        async def _probe(*_args, **_kwargs):
            assert state["open"] == 0, f"DB session still open during {name}"
            assert state["exited"] == state["entered"] >= 1
            state["probes_ran"].append(name)
            return result

        return _probe

    monkeypatch.setattr(health, "_probe_tcp_endpoint", _make_probe("tcp", "connected"))
    monkeypatch.setattr(health, "_probe_shared_config", _make_probe("shared_config", "ready"))
    monkeypatch.setattr(health, "_probe_vector_store", _make_probe("vector_store", "connected"))
    monkeypatch.setattr(
        health, "_probe_celery_worker_deep", _make_probe("celery_worker_deep", "connected")
    )
    monkeypatch.setattr(
        health, "_probe_embedding_provider", _make_probe("embedding_provider", "connected")
    )

    app = FastAPI()
    app.include_router(health.router)

    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="http://test",
    ) as client:
        full_resp = await client.get("/health/full")
        assert full_resp.status_code == 200
        full_payload = full_resp.json()
        assert full_payload["status"] == "healthy"
        assert full_payload["database"] == "connected"
        assert full_payload["celery_worker"] == "connected"
        assert full_payload["embedding_provider_health"] == "connected"
        assert state["entered"] == 1
        assert state["exited"] == 1
        assert state["open"] == 0
        assert state["executed"] == 1
        assert "celery_worker_deep" in state["probes_ran"]
        assert "embedding_provider" in state["probes_ran"]

        shallow_resp = await client.get("/health")
        assert shallow_resp.status_code == 200
        shallow_payload = shallow_resp.json()
        assert shallow_payload["status"] == "healthy"
        assert shallow_payload["celery_worker"] == "skipped"
        assert shallow_payload["embedding_provider_health"] == "skipped"
        assert state["entered"] == 2
        assert state["exited"] == 2
        assert state["open"] == 0
        assert state["executed"] == 2


@pytest.mark.asyncio
async def test_health_full_rolls_back_and_releases_db_session_on_ping_failure(monkeypatch):
    state = {"entered": 0, "open": 0, "exited": 0, "rolled_back": 0, "deep_probes_ran": []}

    class _FailingSession:
        async def execute(self, *_args, **_kwargs):
            assert state["open"] == 1
            raise ConnectionError("db unreachable")

        async def rollback(self):
            state["rolled_back"] += 1

    class _TrackingSessionContext:
        async def __aenter__(self):
            state["entered"] += 1
            state["open"] += 1
            return _FailingSession()

        async def __aexit__(self, exc_type, exc, tb):
            state["open"] -= 1
            state["exited"] += 1
            return False

    monkeypatch.setattr(health, "async_session_maker", lambda: _TrackingSessionContext())

    def _make_probe(name: str, result: str, track_deep: bool = False):
        async def _probe(*_args, **_kwargs):
            assert state["open"] == 0, f"DB session still open during {name}"
            assert state["exited"] == 1
            assert state["rolled_back"] == 1
            if track_deep:
                state["deep_probes_ran"].append(name)
            return result

        return _probe

    monkeypatch.setattr(health, "_probe_tcp_endpoint", _make_probe("tcp", "connected"))
    monkeypatch.setattr(health, "_probe_shared_config", _make_probe("shared_config", "ready"))
    monkeypatch.setattr(health, "_probe_vector_store", _make_probe("vector_store", "disconnected"))
    monkeypatch.setattr(
        health,
        "_probe_celery_worker_deep",
        _make_probe("celery_worker_deep", "connected", track_deep=True),
    )
    monkeypatch.setattr(
        health,
        "_probe_embedding_provider",
        _make_probe("embedding_provider", "connected", track_deep=True),
    )

    app = FastAPI()
    app.include_router(health.router)

    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="http://test",
    ) as client:
        resp = await client.get("/health/full")
        assert resp.status_code == 503
        payload = resp.json()
        assert payload["status"] == "unhealthy"
        assert payload["database"] == "disconnected"
        assert state["entered"] == 1
        assert state["exited"] == 1
        assert state["open"] == 0
        assert state["rolled_back"] == 1
        assert set(state["deep_probes_ran"]) == {"celery_worker_deep", "embedding_provider"}


@pytest.mark.asyncio
async def test_concurrent_health_full_holds_no_db_sessions_during_deep_probes(monkeypatch):
    import asyncio

    concurrency = 5
    state = {"open": 0, "exited": 0, "in_deep_probe": 0, "observed_open_at_peak": None}
    all_in_deep_probe = asyncio.Event()

    class _TrackingSession:
        async def execute(self, *_args, **_kwargs):
            pass

        async def rollback(self):
            pass

    class _TrackingSessionContext:
        async def __aenter__(self):
            state["open"] += 1
            return _TrackingSession()

        async def __aexit__(self, exc_type, exc, tb):
            state["open"] -= 1
            state["exited"] += 1
            return False

    monkeypatch.setattr(health, "async_session_maker", lambda: _TrackingSessionContext())
    monkeypatch.setattr(health, "_probe_tcp_endpoint", AsyncMock(return_value="connected"))
    monkeypatch.setattr(health, "_probe_shared_config", AsyncMock(return_value="ready"))
    monkeypatch.setattr(health, "_probe_vector_store", AsyncMock(return_value="connected"))
    monkeypatch.setattr(health, "_probe_celery_worker_deep", AsyncMock(return_value="connected"))

    async def _slow_embedding_probe():
        state["in_deep_probe"] += 1
        if state["in_deep_probe"] == concurrency:
            state["observed_open_at_peak"] = state["open"]
            all_in_deep_probe.set()
        await asyncio.wait_for(all_in_deep_probe.wait(), timeout=5)
        return "connected"

    monkeypatch.setattr(health, "_probe_embedding_provider", _slow_embedding_probe)

    app = FastAPI()
    app.include_router(health.router)

    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="http://test",
    ) as client:
        responses = await asyncio.gather(
            *(client.get("/health/full") for _ in range(concurrency))
        )

    assert all(resp.status_code == 200 and resp.json()["status"] == "healthy" for resp in responses)
    assert state["exited"] == concurrency
    assert state["open"] == 0
    assert state["observed_open_at_peak"] == 0
