# Premium Economy Architecture & Production Readiness

## Scope and Goals
This document defines a production-ready premium economy architecture for the OrbisCloud monorepo, with explicit trust boundaries, API contracts, reliability controls, reconciliation/audit workflows, incident response, and launch gates.

The target operating model assumes:
- Java 21 + Paper 1.21.11 plugin clients using modern async patterns.
- Strict sync/async separation (`async fetch -> sync apply`) for game-server safety.
- A central ledger of record with deterministic, auditable transaction history.

---

## 1) Three-Tier Architecture

### 1.1 Tier A — Ledger (Source of Truth)
**Purpose:** Authoritative accounting and state transitions for balances, grants, reversals, and refunds.

**Responsibilities:**
- Persist all monetary events in `coinsengine_ledger_events` (append-only + immutable audit fields).
- Enforce invariants:
  - no double-spend,
  - no negative underflow unless explicitly allowed by policy,
  - deterministic idempotency for externally-triggered purchases.
- Versioned schema evolution and migration safety.
- Reconciliation snapshots and replay support.

**Core data model (minimum):**
- `transaction_id` (UUID)
- `account_id` (player UUID or service account)
- `transaction_type` (`PURCHASE`, `GRANT`, `DEBIT`, `CREDIT`, `REVERSAL`, `REFUND`)
- `amount_minor` (integer, minor units)
- `currency`
- `idempotency_key`
- `external_reference` (e.g., order/payment/webhook id)
- `status` (`PENDING`, `COMMITTED`, `FAILED`, `REVERSED`)
- `created_at`, `committed_at`
- `trace_id`, `actor`, `reason`, `metadata_json`

### 1.2 Tier B — Bridge (Integration Boundary)
**Purpose:** Controlled boundary between external providers (e.g., storefronts, payment systems, webhooks) and the internal ledger.

**Responsibilities:**
- API authentication and authorization (scopes and issuer trust).
- Request normalization/validation and anti-replay checks.
- Idempotency-key handling and duplicate suppression.
- Outbound/inbound webhook orchestration with signatures.
- Dead-letter queue (DLQ) for poison/unrecoverable events.

### 1.3 Tier C — Execution Edge (Game Runtime + Plugin)
**Purpose:** Safely apply committed ledger outcomes to Paper runtime without violating server-thread rules.

**Responsibilities:**
- Poll/subscribe for committed actions.
- Execute **sync-only Bukkit operations on the server thread**.
- Run DB/HTTP/cache operations async.
- Maintain player-safe fallback behavior when ledger/bridge unavailable.

**Required async pattern:**
1. Async: fetch pending grants/purchases.
2. Sync: resolve UUID -> online player; apply inventory/permission/world changes.
3. Async: acknowledge completion + persist receipt.
4. Sync (if needed): user-facing confirmation messages.

---

## 2) Threat Model & Trust Boundaries

### 2.1 Assets to Protect
- Economic value and balance integrity.
- Player entitlement state (ranks, items, permissions).
- Secrets: API keys, webhook secrets, DB credentials.
- Audit trail and non-repudiation evidence.

### 2.2 Trust Boundaries
1. **Internet -> Bridge API boundary**
   - Untrusted traffic; enforce mTLS/TLS, authz scopes, WAF/rate limits.
2. **Bridge -> Ledger boundary**
   - Trusted service identity required; least privilege DB/API permissions.
3. **Plugin -> Bridge/Ledger boundary**
   - Treat plugin nodes as semi-trusted; rotate credentials and isolate by environment.
4. **Ops/Admin boundary**
   - Break-glass roles, audited access, dual control for production secrets.

### 2.3 Primary Threats and Mitigations
- **Replay attacks:** Require idempotency key + signed timestamp windows + nonce cache.
- **Duplicate webhooks:** At-least-once safe handlers + idempotent transaction upsert.
- **Forged requests:** HMAC/Ed25519 signatures, issuer validation, clock-skew checks.
- **Race conditions/double apply:** DB constraints + compare-and-set status transitions.
- **Privilege escalation:** Scoped tokens (`coinsengine:transactions:write`, `coinsengine:transactions:read`, `coinsengine:webhooks:send`).
- **Data tampering:** Append-only audit rows + immutable hash chain field (optional).
- **Availability attacks:** Rate limiting, queue backpressure, fail-closed for purchases.

---

## 3) API Contract

### 3.1 Authentication & Scopes
Use short-lived service tokens (JWT/OIDC or equivalent) with explicit scopes:
- `coinsengine:transactions:write` — create purchase/debit/credit intent.
- `coinsengine:transactions:read` — query transaction status/history.
- `coinsengine:webhooks:receive` — receive signed webhook callbacks.
- `coinsengine:reconcile:run` — execute reconciliation/audit endpoints.

### 3.2 Idempotency Semantics
- `Idempotency-Key` header is **required** for all write endpoints.
- Server stores `(scope, route, idempotency_key, request_hash)` for TTL >= 72h (recommended 7d).
- Same key + same hash => return original response (200/201).
- Same key + different hash => `409 IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD`.

### 3.3 Request/Response Schemas (JSON)

#### `POST /v1/coinsengine/transactions`
**Request:**
```json
{
  "accountId": "uuid",
  "type": "PURCHASE",
  "amountMinor": 999,
  "currency": "USD",
  "externalReference": "order_123",
  "reason": "Store purchase: VIP",
  "metadata": {
    "sku": "vip_monthly",
    "source": "storefront"
  }
}
```

**Response (201):**
```json
{
  "transactionId": "uuid",
  "status": "PENDING",
  "idempotencyKey": "...",
  "createdAt": "2026-01-02T03:04:05Z"
}
```

#### `POST /v1/coinsengine/transactions/{transactionId}/commit`
**Request:**
```json
{
  "commitReason": "Payment captured",
  "traceId": "trace-..."
}
```

**Response (200):**
```json
{
  "transactionId": "uuid",
  "status": "COMMITTED",
  "committedAt": "2026-01-02T03:05:05Z"
}
```

#### `GET /v1/coinsengine/transactions/{transactionId}`
**Response (200):**
```json
{
  "transactionId": "uuid",
  "accountId": "uuid",
  "type": "PURCHASE",
  "amountMinor": 999,
  "currency": "USD",
  "status": "COMMITTED",
  "externalReference": "order_123",
  "createdAt": "...",
  "committedAt": "..."
}
```

### 3.4 Error Model
All errors return:
```json
{
  "error": {
    "code": "STRING_CODE",
    "message": "Human-readable summary",
    "retryable": false,
    "traceId": "trace-..."
  }
}
```

**Required codes:**
- `AUTH_UNAUTHORIZED` (401)
- `AUTH_FORBIDDEN_SCOPE` (403)
- `VALIDATION_FAILED` (400)
- `RESOURCE_NOT_FOUND` (404)
- `IDEMPOTENCY_KEY_REQUIRED` (400)
- `IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD` (409)
- `CONFLICT_STATE_TRANSITION` (409)
- `RATE_LIMITED` (429)
- `UPSTREAM_UNAVAILABLE` (503)
- `INTERNAL_ERROR` (500)

---

## 4) Cloudflare / Hetzner Hardening Steps

### 4.1 Cloudflare Edge
- Enforce Full (strict) TLS with modern cipher suites only.
- WAF managed rules + custom rules for API paths.
- Bot management / challenge for suspicious non-service traffic.
- Rate limits per token/IP/path (especially write endpoints).
- Zero Trust service-to-service policies where possible.
- Restrict origin exposure: only Cloudflare egress should reach public API ingress.

### 4.2 Hetzner Host & Network
- Private networking for internal service communication.
- nftables/ufw allowlist (DB and admin ports not public).
- SSH hardening: key-only auth, disable password login, limited users.
- Unattended security updates + kernel patch cadence.
- Filesystem hardening:
  - read-only mounts where practical,
  - noexec on temp volumes where feasible.
- Runtime hardening:
  - systemd unit sandboxing,
  - resource limits,
  - restart policies,
  - healthchecks.

### 4.3 Secrets & Identity
- Secrets in managed store (not repo/env plaintext files).
- Automatic rotation policy and revocation playbook.
- Distinct credentials per environment (dev/stage/prod).
- Audit logs for secret access and administrative actions.

---

## 5) Fallback Modes & Failure Policy

### 5.1 Ghost State Mode (Read-Degraded)
When bridge/ledger is unavailable, plugin may enter **ghost state**:
- Allow non-financial read-only entitlement checks from bounded cache.
- Block authoritative balance mutations.
- Display degraded-mode messaging to players/admins.
- Emit high-priority alerts if ghost state exceeds threshold duration.

### 5.2 Fail-Closed Purchases
- New purchase commits must fail closed when ledger confirmation unavailable.
- Never grant premium goods on uncertain write outcomes.
- Prefer delayed fulfillment over speculative fulfillment.

### 5.3 Webhook Retry Strategy
- At-least-once delivery with exponential backoff + jitter.
- Retry budget and max age (e.g., 24h) before DLQ.
- Signed payload retained for replay from DLQ tooling.
- Operator replay endpoint requiring privileged scope and audit reason.

---

## 6) Reconciliation & Audit using `coinsengine_ledger_events`

### 6.1 Daily Reconciliation Jobs
- Compare ledger totals vs provider settlement reports.
- Compare committed transactions vs execution receipts.
- Detect orphan states:
  - committed-not-applied,
  - applied-without-commit,
  - duplicate external references.

### 6.2 Required Queries/Checks
- Sum by day/currency/type and compare with prior snapshots.
- Uniqueness checks:
  - `(external_reference, type)` unique where applicable,
  - `idempotency_key` uniqueness in write window.
- Status transition legality:
  - only allowed edges (`PENDING -> COMMITTED|FAILED`, `COMMITTED -> REVERSED`).

### 6.3 Audit Artifacts
- Immutable reconciliation report (timestamped + checksum).
- Incident-linked extracts with trace IDs.
- Quarterly restore/replay drill from transaction history.

---

## 7) Incident Response Checklist & Rollback Strategy

### 7.1 Severity Triggers
- Unauthorized transaction mutation.
- Reconciliation mismatch above threshold.
- Widespread API 5xx or queue backlog beyond SLO.
- Signature validation failures spike.

### 7.2 Incident Checklist
1. Declare incident and assign commander.
2. Freeze risky write paths (fail-closed purchase mode).
3. Snapshot current DB and queue offsets.
4. Contain blast radius (revoke keys, isolate nodes, tighten firewall rules).
5. Run targeted reconciliation and identify affected transaction set.
6. Execute compensating entries (reversals/refunds) via audited workflow.
7. Validate consistency post-fix and monitor for recurrence.
8. Publish postmortem with timeline, root cause, and action items.

### 7.3 Rollback Strategy
- Use forward-fix first (preferred) with explicit reversal entries.
- If deployment rollback is required:
  - rollback stateless bridge/execution versions first,
  - preserve ledger schema compatibility,
  - do not delete transaction history.
- Any rollback must include replay verification of queued events and idempotency integrity.

---

## 8) Integration Checklist for CoinsEngine-Integrated Plugin Developer

### 8.1 Dependency Wiring
- Inject bridge client, ledger client, scheduler abstraction, and config POJOs via constructors.
- Validate config at startup (hostnames, TLS, timeouts, token scopes).
- No static mutable singletons for runtime state.

### 8.2 Async Patterns (Paper-Safe)
- Never perform blocking DB/HTTP on server thread.
- Never hold `Player`/`Entity` references across async boundaries; pass UUID only.
- Mandatory `async fetch -> sync apply -> async ack` flow for economy actions.
- Batch large grant applications across ticks.

### 8.3 Reliability Patterns
- Bounded cache with TTL + max size + explicit eviction metrics.
- Rate-limit repeated purchase attempts per player/account.
- Circuit breaker for upstream provider outages.
- Structured logging with `traceId`, `transactionId`, `accountId`.

### 8.4 Load Testing Scenarios
- Burst purchase spikes (10x baseline RPS) with idempotency collisions.
- Webhook duplicate storms and out-of-order delivery.
- Partial outages (ledger latency, bridge 503, DB failover).
- Player join/quit churn during pending entitlement application.

---

## 9) Production Readiness “Done Criteria”
A release is **not production-ready** until all criteria below are met:

1. **Security**
   - All endpoints enforce authn/authz scopes.
   - Signature and replay protections validated.
   - Secrets rotation tested in stage.

2. **Correctness**
   - Idempotency semantics verified under concurrency.
   - Reconciliation jobs pass for 7 consecutive days in staging data.
   - All status transitions validated against allowed state machine.

3. **Reliability**
   - Ghost state, fail-closed purchases, and webhook retry/DLQ tested.
   - Alerting and dashboards cover SLOs, queue depth, and error code rates.
   - Runbook verified by on-call simulation.

4. **Performance**
   - Load test demonstrates target throughput and latency with no server-thread blocking.
   - Backpressure behavior confirmed under overload.

5. **Operability**
   - Incident response checklist reviewed and practiced.
   - Rollback and replay procedures executed successfully in staging.
   - Audit artifacts generated and retained per policy.

---

## 10) Required Pre-Launch Validation Steps
Execute and sign off before production cutover:

1. **API Contract Validation**
   - Schema conformance tests for all request/response payloads.
   - Negative tests for each required error code.

2. **Security Validation**
   - Pen test or focused security review on bridge endpoints.
   - Verify WAF/rate-limit rules and origin lock-down.

3. **Failure Injection**
   - Simulate ledger outage, webhook delays, and duplicate delivery.
   - Confirm fail-closed behavior and recovery without balance drift.

4. **Reconciliation Dry Run**
   - Full-cycle reconciliation against staged settlement data.
   - Manual sample audit of high-value transactions.

5. **Operational Readiness**
   - On-call handoff completed.
   - Runbooks accessible and current.
   - Monitoring alerts tuned to actionable thresholds.

6. **Go/No-Go Gate**
   - Cross-functional sign-off (engineering, ops, security, product).
   - Explicit rollback owner and decision criteria documented.

---

## 11) Migration Plan for Services Still Using Legacy Economy Routes
Before deployment, verify no upstream or downstream integration still depends on removed legacy paths/scopes. Complete the following plan for every dependent service:

1. **Detect legacy dependencies**
   - Search service configs, API clients, and runbooks for removed legacy route usage.
   - Block deploy if any runtime path still points to deprecated economy endpoints.

2. **Map old calls to CoinsEngine-native flows**
   - Replace legacy write operations with `POST /v1/coinsengine/transactions` using idempotency keys.
   - Replace commit/finalize calls with `POST /v1/coinsengine/transactions/{transactionId}/commit`.
   - Replace status polling with `GET /v1/coinsengine/transactions/{transactionId}`.

3. **Update auth scopes and credentials**
   - Rotate tokens to CoinsEngine scopes only:
     - `coinsengine:transactions:write`
     - `coinsengine:transactions:read`
     - `coinsengine:webhooks:receive`
     - `coinsengine:reconcile:run`
   - Remove any token grants tied to retired economy scopes.

4. **Validate async execution behavior in plugin/runtime clients**
   - Keep all HTTP/database calls async.
   - Apply entitlement/world/player mutations only on Paper server thread (`async fetch -> sync apply -> async ack`).
   - Re-test join/quit and retry paths to ensure idempotent commit handling.

5. **Cutover and rollback controls**
   - Deploy with fail-closed purchase mode enabled.
   - Monitor 4xx/5xx, idempotency conflicts, and unapplied committed transactions.
   - Keep rollback to previous client binary available, but preserve CoinsEngine ledger history and replay through idempotent endpoints only.

6. **Deployment gate**
   - Do not promote to production until all external services attest completion of this migration checklist.
