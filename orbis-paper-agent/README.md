# orbis-paper-agent

Paper 1.21.11 backend execution plugin for Orbis Cloud.

## Role in the stack
- Polls Cloud for actions routed to this server.
- Executes approved commands/macros safely.
- Acknowledges results for control-plane observability.

## Compatibility stance
Designed for Paper + Folia scheduler discipline via `OrbisSchedulers`.

## Build baseline
- Java 21 toolchain.
- Gradle Kotlin DSL build (`build.gradle.kts`).
- Legacy scheduler guardrail task (`forbidLegacySchedulers`) runs as part of `check`.

## Signed Config Distribution
The agent fetches a signed config bundle from Orbis Cloud, validates `keyId` + signature, applies safe runtime fields, and reports active `configHash`/`configVersion`.

## Plugin integration snippet
```java
OrbisPaperAgent agent = JavaPlugin.getPlugin(OrbisPaperAgent.class);

JsonObject payload = new JsonObject();
payload.addProperty("server", "survival");

agent.makeSignedApiCall("POST", "/plugin/endpoint", payload)
        .thenAccept(response -> Bukkit.getScheduler().runTask(this, () -> {
            // Handle response on main thread for Bukkit API interactions.
        }))
        .exceptionally(error -> {
            getLogger().warning("API call failed: " + error.getMessage());
            return null;
        });
```

Lookup via `JavaPlugin.getPlugin(OrbisPaperAgent.class)` and keep the HTTP future asynchronous. Do not call `.join()` from the Bukkit main thread.
