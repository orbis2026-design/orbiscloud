# Predictive Remediation Infrastructure

## Overview

OrbisCloud currently operates in a reactive incident model: issues are discovered when players report failures or when the on-call operator notices service degradation. This document outlines the architecture and implementation plan for moving to **proactive, predictive incident management** using open-source observability tooling.

Target stack: **Prometheus** (metrics) + **Loki** (log aggregation) + **Uptime Kuma** (status/availability) → **Alertmanager** → **Grafana** dashboards.

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                     OrbisCloud Services                          │
│                                                                   │
│  orbis-bot        orbis-velocity-link   orbis-paper-agent        │
│  /metrics  ──────► Prometheus ◄──────── metrics headers         │
│  (FastAPI)         scrape every 15s     (orbis-host-agent)       │
│                         │                                         │
│  Loki ◄─── log shipper (Promtail / alloy)                        │
│  (structured JSON logs from all services)                         │
└─────────────────────────────────────────────────────────────────┘
         │                    │
         ▼                    ▼
   Alertmanager          Uptime Kuma
   (alert routing)       (availability checks)
         │                    │
         └──────────┬─────────┘
                    ▼
              Grafana dashboards
              (unified observability)
```

## Prometheus integration plan

### orbis-bot
Expose a `/metrics` endpoint via the existing FastAPI app (see `tools/prometheus/orbis_bot_metrics.py` for the reference implementation module).

Metrics to expose:
- `orbis_auth_resolve_total` (counter, labels: `auth_type={premium,bedrock,cracked}`, `result={success,fail,cache_hit}`)
- `orbis_auth_resolve_duration_seconds` (histogram, buckets: 0.1, 0.25, 0.5, 1.0, 2.0, 5.0)
- `orbis_nonce_cache_size` (gauge) — early warning for replay attack or load spike
- `orbis_rate_limit_hits_total` (counter, labels: `bucket`)
- `orbis_action_queue_depth` (gauge, labels: `server`)
- `orbis_active_challenges` (gauge) — active Discord 2FA challenges in flight
- `orbis_db_write_duration_seconds` (histogram, labels: `operation`) — SQLite WAL contention signal
- `orbis_request_duration_seconds` (histogram, labels: `endpoint`, `method`)

### orbis-paper-agent
The paper-agent already partially exposes metrics via response headers. Extend with:
- TPS (ticks per second) and MSPT (milliseconds per tick)
- Player count per server
- Poll success/failure rates per action-poll cycle

### orbis-velocity-link
Add metrics logging to the auth and connection pipeline:
- Auth cache hit/miss rate (`authTypeCache` lookups)
- Challenge poll count and timeout rate
- Connection rates by auth type (premium/bedrock/cracked)

### orbis-web
Next.js custom metrics for:
- API latency (webhook processing time, storefront response time)
- Webhook processing time distribution

### orbis-host-agent
- Service status (up/down per managed service)
- Request latency per control endpoint

## Loki log aggregation plan

All services should emit structured JSON logs. Configure Promtail or Grafana Alloy to ship logs from each service's stdout/journal to Loki.

### Pattern-match alert rules

| Pattern | Source | Alert Meaning |
|---|---|---|
| `status=203/EXEC` | systemd journal | Service ExecStart misconfiguration |
| `Bad signature` | orbis-bot | Possible replay or key rotation issue |
| `Replay detected` | orbis-bot | Active replay attack |
| `Rate limited` | orbis-bot | Upstream API (Mojang/Discord) degradation |
| `auth_service_unavailable` | orbis-velocity-link | Auth resolve endpoint unreachable |
| `Bedrock spoof` | orbis-velocity-link | Bedrock prefix spoof attempt |
| `challenge_timeout` | orbis-velocity-link | Discord 2FA delivery failure |

### Structured logging format recommendation

All orbis-bot log lines should use JSON format:
```json
{"ts": "2026-03-05T13:00:00Z", "level": "warn", "event": "auth_service_unavailable", "username": "...", "latency_ms": 5012}
```

This enables Loki label-based filtering and Grafana LogQL queries without regex parsing overhead.

## Uptime Kuma monitoring targets

Import via `tools/uptime-kuma/orbis-endpoints.json`.

| Target | URL | Interval | Criticality |
|---|---|---|---|
| orbis-bot `/health` | `https://cloud.example.net/health` | 30s | Critical |
| orbis-host-agent `/health` | `https://host-alpha.internal:8443/health` | 30s | High |
| orbis-web | `https://web.example.net` | 60s | High |
| Mojang API | `https://api.mojang.com` | 120s | Critical for Phase 1 auth-resolve |
| Discord API | `https://discord.com/api/v10/gateway` | 120s | Critical for Phase 3 2FA challenges |
| Cloudflare edge | `https://cloudflare.com` | 300s | Informational |

## Predictive alerting rules

These rules fire before an outage, based on leading indicators specific to the hybrid auth system:

### 1. Auth cache hit-rate drop (Mojang API degradation predictor)
```yaml
alert: AuthCacheHitRateLow
expr: |
  rate(orbis_auth_resolve_total{result="cache_hit"}[5m]) /
  rate(orbis_auth_resolve_total[5m]) < 0.70
for: 3m
annotations:
  summary: "Auth cache hit rate below 70% — possible Mojang API degradation or cache TTL misconfiguration"
```

### 2. Cracked challenge timeout rate (Discord API issues predictor)
```yaml
alert: ChallengeTimeoutRateHigh
expr: |
  rate(orbis_auth_resolve_total{auth_type="cracked",result="challenge_timeout"}[5m]) /
  rate(orbis_auth_resolve_total{auth_type="cracked"}[5m]) > 0.20
for: 2m
annotations:
  summary: "More than 20% of cracked auth challenges are timing out — predict Discord API issues"
```

### 3. Identity key collision spike (naming conflict predictor)
```yaml
alert: IdentityCollisionSpike
expr: rate(orbis_auth_resolve_total{result="identity_collision"}[5m]) > 0.5
for: 1m
annotations:
  summary: "Identity key collision rate spike — possible naming conflict or migration issue"
```

### 4. SQLite write latency P95 (contention predictor, pre-PostgreSQL migration)
```yaml
alert: SQLiteWriteLatencyHigh
expr: histogram_quantile(0.95, rate(orbis_db_write_duration_seconds_bucket[5m])) > 0.1
for: 5m
annotations:
  summary: "SQLite P95 write latency above 100ms — predict contention (migrate to PostgreSQL)"
```

### 5. Nonce cache size (replay attack or load spike predictor)
```yaml
alert: NonceCacheSizeHigh
expr: orbis_nonce_cache_size > 15000
for: 2m
annotations:
  summary: "Nonce cache above 15,000 entries — predict replay attack or unexpected load spike"
```

### 6. Auth-resolve P99 latency (service degradation predictor)
```yaml
alert: AuthResolveP99High
expr: histogram_quantile(0.99, rate(orbis_auth_resolve_duration_seconds_bucket[5m])) > 2.0
for: 3m
annotations:
  summary: "Auth-resolve P99 above 2s — predict service degradation for connecting players"
```

## systemd watchdog integration

Add `WatchdogSec=30` to all orbis service units. The service process must call `sd_notify(WATCHDOG=1)` at least every 30 seconds or systemd will restart it automatically.

### orbis-bot watchdog integration

In `bot.py`, add a background health loop:

```python
import os, asyncio, signal

async def watchdog_loop():
    """Notify systemd watchdog every 15 seconds.

    Requires either the ``sdnotify`` package (``pip install sdnotify``) or
    manual UNIX socket communication as shown below.
    """
    while True:
        try:
            # Option A: use the sdnotify package (recommended).
            #   pip install sdnotify
            #   from sdnotify import SystemdNotifier
            #   SystemdNotifier().notify("WATCHDOG=1")

            # Option B: direct UNIX socket communication (no extra dependency).
            notify_socket = os.environ.get("NOTIFY_SOCKET")
            if notify_socket:
                import socket
                sock = socket.socket(socket.AF_UNIX, socket.SOCK_DGRAM)
                sock.connect(notify_socket)
                sock.send(b"WATCHDOG=1")
                sock.close()
        except Exception:
            pass
        await asyncio.sleep(15)
```

See `tools/systemd/orbis-bot.service` for the complete service unit with watchdog configuration.

### orbis-host-agent watchdog integration

Same pattern as orbis-bot. The `/health` endpoint response serves as an implicit health signal; the watchdog loop should also call internal health checks before notifying systemd.

## Grafana dashboard concepts

### "Purchase to execution" pipeline dashboard
- Panels: webhook receipt → action queue insert → paper-agent poll → action ACK
- Latency at each stage (P50/P95/P99)
- Error rate per stage

### Auth-resolve latency by player type
- Separate latency histograms for `premium`, `bedrock`, and `cracked` auth paths
- Cache hit/miss overlay
- Mojang API response time (separate Prometheus job)

### Player category distribution over time
- Stacked area chart: Java Premium / Bedrock/Geyser / Cracked/Offline connections per hour
- Useful for capacity planning and detecting unusual shifts in player composition

### Identity collision and migration metrics
- `identity_key` collision events over time
- Dual-write success/failure rate (during PostgreSQL migration phase)
- Auth cache eviction rate (from `authCacheMaxSize` enforcement in orbis-velocity-link)
