# Paper + Folia Support (Development Rules)

This repo is designed to run cleanly on **Paper** today and switch to **Folia** later without large rewrites.

Paper provides Folia-compatible schedulers and will internally handle them when running on Paper. The rule is simple:

> **Never depend on "the main thread".**  
> Always schedule work using the correct scheduler type.

Reference: Paper docs, "Supporting Paper and Folia".  
- Schedulers and detection: https://docs.papermc.io/paper/dev/folia-support/  
- API Javadoc: https://jd.papermc.io/paper/

---

## 0) The golden constraints

### ✅ Allowed patterns (future-proof)
- **Global scheduler**: console commands, global lists, misc server state not tied to a location.
- **Region scheduler**: block/chunk/world changes at a specific `Location`.
- **Entity scheduler**: changes on a specific `Entity` or `Player` (follows teleports).
- **Async scheduler**: HTTP, database, disk I/O, crypto, JSON, CPU compute.

### ❌ Avoid patterns (will break or degrade on Folia)
- Using `Bukkit.getScheduler().runTask*` / CraftScheduler directly for "main thread" execution.
- Touching world/entity state from async contexts.
- Global scans or mass operations (especially per-tick or over many chunks).

---

## 1) Orbis scheduler wrapper (mandatory)

We added `net.orbis.OrbisSchedulers` as the single point of scheduling.

Use it everywhere:

- `OrbisSchedulers.runGlobalNow(plugin, runnable)`
- `OrbisSchedulers.runGlobalFixedRateTicks(plugin, runnable, initialDelayTicks, periodTicks)`
- `OrbisSchedulers.runAsyncNow(plugin, runnable)`
- `OrbisSchedulers.runAsyncFixedRateSeconds(plugin, runnable, initialDelaySeconds, periodSeconds)`
- `OrbisSchedulers.runAtLocation(plugin, location, runnable)`
- `OrbisSchedulers.runOnEntityNextTick(plugin, entity, runnable)`

Why: one API surface, fewer footguns, and Paper will emulate the behavior while you remain Folia-ready.

---

## 2) Thread ownership rules (what to do when)

### World / blocks
- Always schedule via **region scheduler** using the **Location** you are modifying:
  - `OrbisSchedulers.runAtLocation(plugin, location, () -> { ... })`

### Players / entities
- Always schedule via **entity scheduler**:
  - `OrbisSchedulers.runOnEntityNextTick(plugin, player, () -> { ... })`

### Network & storage
- Always async:
  - `OrbisSchedulers.runAsyncNow(plugin, () -> httpCall())`

---

## 3) Safe state patterns (so you don't fight Folia)

- Store `UUID`s, not `Player` references, across async boundaries.
- Cache computed values (avoid re-fetching on every join).
- Use bounded queues (backpressure) for tasks that can spike (commands, webhooks).
- If you need to "respond" to a player after async work:
  1) do async work
  2) schedule a follow-up on entity/global scheduler to send messages or apply changes

---

## 4) Folia detection (rarely needed)

You usually don't need branching logic. If you do, use:

`OrbisSchedulers.isFolia()`

But prefer behavior that is correct on both.

---

## 5) Review checklist for any new feature

Before merging new code, verify:

- [ ] No `Bukkit.getScheduler()` usage in new code.
- [ ] All I/O and HTTP happens via async scheduler.
- [ ] All entity operations are scheduled via entity scheduler.
- [ ] All block/world operations are scheduled via region scheduler.
- [ ] No mass per-tick loops. Any repeating work is bounded and has backpressure.
- [ ] Reload safety: tasks cancel on disable (`OrbisSchedulers.cancelAll(plugin)`).

