# Roadmap (Prioritized)

## Phase A: Reliability hardening
1. Add production service templates (systemd/NSSM + env injection examples).
2. Add startup self-check endpoint/report for config mismatches.
3. Add backup/restore runbook for SQLite + migration paths.
4. Keep `docs/USER_GUIDE.md` as single operational source of truth.

## Phase B: Security hardening
5. Implement OWNER step-up auth (2FA) for privileged web controls.
6. Add key/secret vault with key-id rotation workflow.
7. Add signed remote control endpoints with strict scope/allowlists.

## Phase C: Throughput and observability
8. Tune polling defaults and adaptive backoff.
9. Move high-churn state to external DB when load requires.
10. Add structured metrics/tracing and end-to-end action dashboards.

## Phase D: Product cohesion
11. Align purchase events with richer in-game action contracts.
12. Expose capability negotiation and node status in owner UI.
13. Ship “purchase -> queue -> execution -> ACK” timeline view.
