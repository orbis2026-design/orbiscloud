# Offline/Cracked Mode Migration Guide

> **Status: Migration complete.** This document is retained for reference and post-migration audit purposes. The hybrid auth system (all 7 phases of `docs/HYBRID_AUTH_ROADMAP.md`) is live in production supporting Java Premium, Bedrock/Geyser, and Cracked/Offline player categories.

---

This runbook outlines the development-phase migration from premium-only UUID assumptions to full offline/cracked compatibility, while remaining compatible with Floodgate/Geyser players.

## 1) Why migration is required

Current integrations commonly rely on a single Java UUID field as identity. In offline/cracked mode:

- Java UUIDs are no longer Mojang-authenticated identity proofs.
- Name-based identity can be spoofed unless canonicalized.
- Bedrock identity (Floodgate/Geyser) does not map cleanly to legacy Java-only assumptions.

Result: linking, social, and access decisions can drift or be abused unless identity contracts are upgraded first.

## 2) Migration goals

1. Preserve player continuity during cutover.
2. Prevent account takeovers or accidental relinking.
3. Support Java online/offline and Bedrock clients under one canonical identity model.
4. Keep rollback simple while still in development.

## 3) Identity model (recommended)

Adopt a canonical identity envelope across proxy ↔ cloud ↔ web/admin flows:

- `identity_key` (canonical account key used for authz/link/social)
- `platform` (`java` or `bedrock`)
- `network_mode` (`online` or `offline`)
- `java_uuid` (when applicable)
- `floodgate_uuid` (when applicable)
- `xuid` (when available)
- `username` (display/routing aid, not sole authority)

Canonical precedence recommendation:
1. Floodgate UUID
2. XUID
3. Configured Java offline strategy (`offline_uuid_v3` preferred over raw name-only)

## 4) Phased rollout plan

### Phase A — dual-write identity (no behavior change)

- Keep existing UUID-based calls functioning.
- Add canonical identity fields to all signed API calls.
- Persist both legacy and canonical identity mappings in cloud DB.
- Add diagnostics endpoint/reporting for identity collisions.

### Phase B — link flow hardening

- Bind link codes to canonical identity, not UUID alone.
- Keep short TTL + one-time use semantics.
- Reject ambiguous/duplicate identity matches with explicit remediation states.

### Phase C — autosend/reconnect behavior

- Add proxy-side auto-send for linked users (to configured target).
- Keep pending join intents while backend server restarts.
- Retry with bounded backoff and expiry while players stay online on hub.

### Phase D — offline mode flip (development)

- Enable offline mode in controlled test environment.
- Validate Java + Bedrock identity resolution end-to-end.
- Run synthetic reconnect + maintenance + link edge-case tests.

### Phase E — cleanup

- Remove legacy UUID-only logic when confidence is high.
- Keep migration logs and fallback toggles for one release cycle.

## 5) Floodgate/Geyser compatibility checklist

- Detect Bedrock players and attach platform marker to every identity-sensitive API call.
- Resolve social/party target lookups via canonical identity service, not name->UUID shortcuts.
- Ensure message UX is platform-aware (Java vs Bedrock flow hints).
- Validate permission/group grant side effects do not assume Java-only UUID semantics.

## 6) Proxy behavior checklist (orbis-velocity-link)

- Access check endpoints accept canonical identity payloads.
- Link status polling validates canonical identity.
- `/link` success path can trigger immediate auto-send to target server.
- Maintenance responses remain authoritative and cached with short TTL.
- Reconnect queue stores UUID + target + expiry/retry metadata only; re-fetch Player object before connect attempts.

## 7) Cloud/web contract checklist

- Signed request verification remains unchanged (Signature v2).
- API schemas updated to include identity envelope fields.
- Admin diagnostics surfaces show identity-source and collision state.
- Owner/admin tools include recovery actions for duplicate identity claims.

## 8) Development test matrix (minimum)

- Java player already linked before migration
- Java player linking after migration
- Bedrock player linking and reconnecting
- Survival restart while linked player is online on hub
- Maintenance toggle during reconnect attempts
- Duplicate name collision in offline mode

## 9) Rollback strategy (development)

- Keep a feature flag to disable canonical-only enforcement.
- Keep dual-read/dual-write for at least one iteration cycle.
- Preserve migration audit logs and mapping snapshots.

## 10) Exit criteria before production planning

- No unresolved identity collisions in test data.
- Link success/failure telemetry is stable and explainable.
- Reconnect success rate under controlled restart tests meets target.
- Operators can diagnose and resolve identity mismatches from documented runbooks.
