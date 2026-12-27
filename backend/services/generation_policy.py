"""Bounded generation retries and process-local provider circuit breaking."""

import asyncio
from dataclasses import dataclass
from random import uniform
from threading import Lock
from time import monotonic

import httpx

from backend.config import settings
from backend.providers.llm.exceptions import (
    ProviderError, ProviderRateLimitError, ProviderTimeoutError, ProviderUnavailableError,
)
from backend.providers.llm.factory import LLMProviderFactory


@dataclass
class Circuit:
    failures: int = 0
    open_until: float = 0
    probe: bool = False


_circuits: dict[str, Circuit] = {}
_lock = Lock()
_transient = (ProviderRateLimitError, ProviderTimeoutError, ProviderUnavailableError, TimeoutError, httpx.TransportError)


def _temporary(exc: Exception) -> bool:
    if isinstance(exc, _transient):
        return True
    status = getattr(exc, "status_code", None) or getattr(exc, "code", None)
    if isinstance(exc, httpx.HTTPStatusError):
        status = exc.response.status_code
    return status in (408, 429, 500, 502, 503, 504)


def _admit(name: str) -> tuple[Circuit, bool] | None:
    with _lock:
        circuit = _circuits.setdefault(name, Circuit())
        if circuit.probe or circuit.open_until > monotonic():
            return None
        probe = bool(circuit.open_until)
        circuit.probe = probe
        return circuit, probe


def _record(circuit: Circuit, probe: bool, *, attempted: bool, succeeded: bool, failed: bool) -> None:
    with _lock:
        if probe:
            circuit.probe = False
            if succeeded:
                circuit.failures = 0
                circuit.open_until = 0
            elif attempted:
                circuit.failures += 1
                circuit.open_until = monotonic() + settings.llm_circuit_reset_seconds
            return
        if succeeded:
            if not circuit.open_until:
                circuit.failures = 0
                circuit.open_until = 0
            return
        if failed:
            circuit.failures += 1
            if circuit.failures >= settings.llm_circuit_threshold:
                circuit.open_until = monotonic() + settings.llm_circuit_reset_seconds


async def generate_with_policy(primary: str, default: str, **request) -> tuple[str, str]:
    fallback = settings.llm_fallback_provider.strip().lower()
    deadline = monotonic() + settings.llm_generation_deadline_seconds
    initialization_failed = False
    for name in dict.fromkeys((primary, default if primary != default else "", fallback)):
        if not name or (name == default and name not in (primary, fallback) and not initialization_failed):
            continue
        admission = _admit(name)
        if admission is None:
            continue
        circuit, probe = admission
        attempted = False
        succeeded = False
        failed = False
        try:
            try:
                provider = LLMProviderFactory.create_provider(name)
            except (ValueError, ProviderError):
                initialization_failed = True
                attempted = probe
                failed = probe
                continue
            attempts = 1 if probe else settings.llm_generation_attempts
            for attempt in range(attempts):
                remaining = deadline - monotonic()
                if remaining <= 0:
                    break
                attempted = True
                try:
                    timeout = min(settings.llm_attempt_timeout_seconds, remaining)
                    text = await asyncio.wait_for(provider.generate_text(**request), timeout=timeout)
                    succeeded = True
                    failed = False
                    return text, name
                except Exception as exc:
                    if not _temporary(exc):
                        failed = True
                        raise ProviderError(provider=name) from None
                    failed = True
                    if attempt + 1 < attempts:
                        backoff = 0.2 * 2**attempt + uniform(0, 0.1)
                        if backoff >= max(0, deadline - monotonic()):
                            break
                        await asyncio.sleep(backoff)
        except asyncio.CancelledError:
            failed = probe
            raise
        finally:
            _record(circuit, probe, attempted=attempted, succeeded=succeeded, failed=failed)
    raise ProviderUnavailableError()
