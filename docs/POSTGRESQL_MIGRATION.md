# SQLite → PostgreSQL Migration Plan

## Why migrate

The hybrid auth system (all 7 phases complete) introduces a 3× identity write load on SQLite compared to the prior premium-only mode. Concurrent traffic patterns under hybrid auth include:

- Webhook ingestion writes
- Auth-resolve queries and `auth_sessions` / `auth_challenges` table churn
- Action-poll and ACK cycles
- Link-status updates and `nonces` table rotation
- `identity_key` dual-write overhead on the `access` table

SQLite WAL mode handles modest concurrency but begins to show write contention under simultaneous webhook + auth-resolve + action-poll + link-status traffic at production scale. The `nonces` table in particular has high churn (insert + delete on every signed API call). PostgreSQL provides concurrent writers, connection pooling, row-level locking, and proper index performance for this workload.

## Current SQLite schema inventory

Tables from `db_init()`:
- `access`
- `server_policies`
- `server_access`
- `server_heartbeats`
- `config_desired`
- `config_applied_reports`
- `link_codes`
- `mc_cache`
- `audit_log`
- `nonces`
- `discord_role_flags`
- `maintenance_whitelist`
- `actions`
- `tickets`
- `ticket_departments`
- `ticket_panels`
- `giveaways`
- `giveaway_entries`
- `auth_sessions`
- `auth_challenges`
- `premium_claims`

Tables from `db_init_social()`:
- `presence`
- `friends`
- `friend_requests`
- `friend_blocks`
- `parties`
- `party_members`
- `party_invites`
- `reward_claims`
- `reward_pending`

## Migration strategy

Following the same dual-write pattern used in the identity migration:

### Phase 1: Dual-write
- Add PostgreSQL connection alongside existing SQLite connection.
- Write all mutations to both databases; reads still served from SQLite.
- Validates data equivalence without risk to production reads.
- Monitor write latency delta between the two backends.

### Phase 2: Read-switch
- Switch non-critical reads to PostgreSQL (e.g., `mc_cache`, `presence`, `parties`).
- Keep SQLite as authoritative for `access`, `auth_sessions`, `nonces` until confidence is established.
- Run shadow-compare read validation on a sample of queries.

### Phase 3: Cutover
- Switch all reads to PostgreSQL.
- Disable SQLite writes.
- Keep SQLite file as read-only backup for one release cycle.
- Remove dual-write code after validation period.

## Required code changes

### Dependency swap
- Replace `aiosqlite` with `asyncpg` (preferred for pure-async PostgreSQL) or `databases` library with a PostgreSQL backend.
- Update `requirements.txt` accordingly.

### SQL dialect changes
| SQLite pattern | PostgreSQL equivalent |
|---|---|
| `?` placeholder | `$1`, `$2`, … positional params |
| `INSERT OR REPLACE INTO` | `INSERT ... ON CONFLICT (...) DO UPDATE SET` |
| `INTEGER PRIMARY KEY AUTOINCREMENT` | `BIGSERIAL PRIMARY KEY` |
| `PRAGMA table_info(...)` migration checks | Proper migration tooling (Alembic or explicit DDL) |
| `PRAGMA journal_mode=WAL` | Not applicable (PostgreSQL uses MVCC) |
| `PRAGMA foreign_keys=ON` | `SET session_characteristics AS TRANSACTION ISOLATION LEVEL ...` (per-connection) |
| `REAL` for floats | `DOUBLE PRECISION` or `NUMERIC` |
| `TEXT` for JSON blobs | `JSONB` for queryable JSON, `TEXT` for opaque blobs |

### Connection pooling
- Use `asyncpg.create_pool(min_size=2, max_size=10)` for the main pool.
- Use a separate pool or dedicated connection for the `nonces` table (high-churn).
- Set appropriate `command_timeout` to match current `api_timeout_seconds` SLO.

### Transaction isolation
- `nonces` inserts must use `SERIALIZABLE` or at minimum `READ COMMITTED` with `ON CONFLICT DO NOTHING` to prevent replay acceptance under concurrent requests.
- `auth_sessions` and `auth_challenges` updates should use `FOR UPDATE` row locks where challenge state transitions are involved.

## Environment changes

| Old | New |
|---|---|
| `DB_PATH=/path/to/orbis.db` | `DATABASE_URL=postgresql+asyncpg://user:pass@host:5432/orbis` |

The `DATABASE_URL` format should follow the SQLAlchemy async URL convention for forward compatibility with Alembic.

## Performance targets

- Connection pool: 2–10 connections (tune based on observed concurrency).
- Prepared statements: use `asyncpg` statement caching for hot queries (`nonces`, `access`, `auth_sessions`).
- `nonces` table: add a `created_at` index for efficient TTL-based cleanup; run cleanup as a scheduled task.
- P95 write latency target: < 5 ms for `nonces` inserts under normal load.

## Rollback plan

- Keep the SQLite database file intact and read-only for one full release cycle after cutover.
- The dual-write phase ensures SQLite remains consistent until read-switch is complete.
- To roll back: revert `DATABASE_URL` to `DB_PATH`, re-enable SQLite read path.
- Tag the final SQLite snapshot with the cutover commit SHA for audit purposes.

## Migration tooling

Use [Alembic](https://alembic.sqlalchemy.org/) for schema versioning:

```bash
pip install alembic
alembic init alembic
# Configure alembic.ini with DATABASE_URL
alembic revision --autogenerate -m "initial_postgresql_schema"
alembic upgrade head
```

This replaces the current `PRAGMA table_info`-based migration checks in `db_init()` with proper versioned migrations.
