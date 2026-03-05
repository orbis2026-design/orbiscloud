# Roadmap (Prioritized)

## Phase A: Reliability hardening
1. Add production service templates (systemd/NSSM examples).
2. Add startup self-check endpoint/report for config mismatches.
3. Add backup/restore runbook for SQLite + migration paths.

## Phase B: Throughput and scalability
4. Tune polling defaults and introduce adaptive backoff.
5. Move high-churn state (nonces/actions) to external DB when load requires.
6. Introduce structured metrics/tracing across all components.

## Phase C: Product cohesion
7. Align webstore purchase events with richer in-game action contracts.
8. Expose capability negotiation in UI/admin tooling.
9. Provide end-to-end “purchase to execution” observability dashboard.

## Phase D: Developer ergonomics
10. Reduce duplicate/legacy docs and keep one canonical path per component.
11. Expand integration test harness for signed requests and action lifecycle.
12. Formalize release checklist with compatibility matrix (Paper/Folia/Velocity).

## Phase E: Post-Hybrid-Auth hardening
13. Add auth-resolve latency monitoring and Mojang API circuit breaker.
14. Complete SQLite → PostgreSQL migration for orbis-bot under hybrid auth identity load.
15. Deploy predictive remediation infrastructure (Prometheus + Loki + Uptime Kuma).
16. Add auth cache LRU eviction and size monitoring to orbis-velocity-link.
