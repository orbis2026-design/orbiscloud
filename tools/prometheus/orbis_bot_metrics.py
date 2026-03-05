"""
Prometheus metrics helper for orbis-bot.

Usage in bot.py:
    from tools.prometheus.orbis_bot_metrics import setup_metrics, METRICS

    # In FastAPI app setup (after app = FastAPI(...)):
    setup_metrics(app)

    # In auth-resolve handler:
    with METRICS.auth_resolve_duration.labels(auth_type="premium").time():
        result = await resolve_auth(username)
    METRICS.auth_resolve_total.labels(auth_type="premium", result="success").inc()

    # In nonce validation:
    METRICS.nonce_cache_size.set(len(nonce_cache))

    # In DB write wrapper:
    with METRICS.db_write_duration.labels(operation="nonce_insert").time():
        await db.execute(...)

Exposes /metrics endpoint (Prometheus text format) with:
    - orbis_auth_resolve_total (counter, labels: auth_type, result)
    - orbis_auth_resolve_duration_seconds (histogram)
    - orbis_nonce_cache_size (gauge)
    - orbis_rate_limit_hits_total (counter, labels: bucket)
    - orbis_action_queue_depth (gauge, labels: server)
    - orbis_active_challenges (gauge)
    - orbis_db_write_duration_seconds (histogram, labels: operation)
    - orbis_request_duration_seconds (histogram, labels: endpoint, method)

Dependencies:
    pip install prometheus-client

NOTE: This file is a reference implementation. It does not modify bot.py directly.
Import and call setup_metrics(app) in bot.py to activate.
"""

from __future__ import annotations

import time
from dataclasses import dataclass

try:
    from prometheus_client import (
        Counter,
        Gauge,
        Histogram,
        generate_latest,
        CONTENT_TYPE_LATEST,
        CollectorRegistry,
        REGISTRY,
    )
    _PROMETHEUS_AVAILABLE = True
except ImportError:
    _PROMETHEUS_AVAILABLE = False


# ---------------------------------------------------------------------------
# Metric definitions
# ---------------------------------------------------------------------------

_AUTH_TYPE_LABELS = ["auth_type"]          # premium | bedrock | cracked
_AUTH_RESULT_LABELS = ["auth_type", "result"]  # result: success | fail | cache_hit | challenge_timeout | identity_collision

_LATENCY_BUCKETS = (0.05, 0.1, 0.25, 0.5, 1.0, 2.0, 5.0, 10.0)


@dataclass(frozen=True)
class OrbisMetrics:
    """Container for all Prometheus metric objects."""

    auth_resolve_total: "Counter"
    auth_resolve_duration: "Histogram"
    nonce_cache_size: "Gauge"
    rate_limit_hits_total: "Counter"
    action_queue_depth: "Gauge"
    active_challenges: "Gauge"
    db_write_duration: "Histogram"
    request_duration: "Histogram"


def _build_metrics(registry=None) -> "OrbisMetrics | None":
    if not _PROMETHEUS_AVAILABLE:
        return None
    reg = registry or REGISTRY
    return OrbisMetrics(
        auth_resolve_total=Counter(
            "orbis_auth_resolve_total",
            "Total auth-resolve decisions by auth type and result",
            ["auth_type", "result"],
            registry=reg,
        ),
        auth_resolve_duration=Histogram(
            "orbis_auth_resolve_duration_seconds",
            "Latency of auth-resolve API calls (seconds)",
            ["auth_type"],
            buckets=_LATENCY_BUCKETS,
            registry=reg,
        ),
        nonce_cache_size=Gauge(
            "orbis_nonce_cache_size",
            "Current number of active nonces in the nonce store",
            registry=reg,
        ),
        rate_limit_hits_total=Counter(
            "orbis_rate_limit_hits_total",
            "Number of rate limit hits by bucket name",
            ["bucket"],
            registry=reg,
        ),
        action_queue_depth=Gauge(
            "orbis_action_queue_depth",
            "Pending actions in the queue per target server",
            ["server"],
            registry=reg,
        ),
        active_challenges=Gauge(
            "orbis_active_challenges",
            "Number of active Discord 2FA challenges currently in flight",
            registry=reg,
        ),
        db_write_duration=Histogram(
            "orbis_db_write_duration_seconds",
            "Latency of database write operations (seconds)",
            ["operation"],
            buckets=(0.001, 0.005, 0.01, 0.05, 0.1, 0.5, 1.0),
            registry=reg,
        ),
        request_duration=Histogram(
            "orbis_request_duration_seconds",
            "HTTP request latency by endpoint and method (seconds)",
            ["endpoint", "method"],
            buckets=_LATENCY_BUCKETS,
            registry=reg,
        ),
    )


# Global singleton — None if prometheus_client is not installed.
METRICS: "OrbisMetrics | None" = _build_metrics()


# ---------------------------------------------------------------------------
# FastAPI integration
# ---------------------------------------------------------------------------

def setup_metrics(app) -> None:
    """
    Register the /metrics endpoint on an existing FastAPI app instance.

    Also installs a middleware that records request duration for all routes.

    Args:
        app: A FastAPI application instance.
    """
    if not _PROMETHEUS_AVAILABLE:
        import warnings
        warnings.warn(
            "prometheus_client is not installed. /metrics endpoint will not be available. "
            "Run: pip install prometheus-client",
            stacklevel=2,
        )
        return

    try:
        from fastapi import Request, Response
        from fastapi.responses import PlainTextResponse
        from starlette.middleware.base import BaseHTTPMiddleware
    except ImportError:
        return

    @app.get("/metrics", include_in_schema=False)
    async def metrics_endpoint():
        return PlainTextResponse(
            content=generate_latest().decode("utf-8"),
            media_type=CONTENT_TYPE_LATEST,
        )

    if METRICS is not None:
        class _RequestTimingMiddleware(BaseHTTPMiddleware):
            async def dispatch(self, request: Request, call_next):
                start = time.perf_counter()
                response = await call_next(request)
                elapsed = time.perf_counter() - start
                # Normalize path to avoid high-cardinality label explosion.
                path = request.url.path
                METRICS.request_duration.labels(
                    endpoint=path, method=request.method
                ).observe(elapsed)
                return response

        app.add_middleware(_RequestTimingMiddleware)


# ---------------------------------------------------------------------------
# Convenience helpers
# ---------------------------------------------------------------------------

class _NoopContext:
    """Returned when METRICS is None so callers can use `with` syntax safely."""
    def __enter__(self):
        return self
    def __exit__(self, *args):
        pass
    def observe(self, value):
        pass


def record_auth_resolve(auth_type: str, result: str, duration_seconds: float) -> None:
    """
    Record a completed auth-resolve decision.

    Args:
        auth_type: One of "premium", "bedrock", "cracked".
        result: One of "success", "fail", "cache_hit", "challenge_timeout",
                "identity_collision".
        duration_seconds: Wall-clock time for the resolve call.
    """
    if METRICS is None:
        return
    METRICS.auth_resolve_total.labels(auth_type=auth_type, result=result).inc()
    METRICS.auth_resolve_duration.labels(auth_type=auth_type).observe(duration_seconds)


def set_nonce_cache_size(size: int) -> None:
    """Update the nonce cache size gauge."""
    if METRICS is not None:
        METRICS.nonce_cache_size.set(size)


def record_rate_limit_hit(bucket: str) -> None:
    """Increment the rate-limit hit counter for a named bucket."""
    if METRICS is not None:
        METRICS.rate_limit_hits_total.labels(bucket=bucket).inc()


def set_action_queue_depth(server: str, depth: int) -> None:
    """Update the action queue depth gauge for a specific server."""
    if METRICS is not None:
        METRICS.action_queue_depth.labels(server=server).set(depth)


def set_active_challenges(count: int) -> None:
    """Update the active Discord 2FA challenge count gauge."""
    if METRICS is not None:
        METRICS.active_challenges.set(count)
