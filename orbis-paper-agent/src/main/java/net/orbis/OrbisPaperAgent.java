package net.orbis;

import com.google.gson.*;
import org.bukkit.Bukkit;
import org.bukkit.ChatColor;
import org.bukkit.OfflinePlayer;
import org.bukkit.command.Command;
import org.bukkit.command.CommandExecutor;
import org.bukkit.command.CommandSender;
import org.bukkit.command.TabCompleter;
import org.bukkit.entity.Player;
import org.bukkit.plugin.java.JavaPlugin;
import org.bukkit.event.EventHandler;
import org.bukkit.event.Listener;
import org.bukkit.event.player.AsyncPlayerPreLoginEvent;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.io.BufferedReader;
import java.io.BufferedWriter;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.OutputStreamWriter;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Instant;
import java.net.InetAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.time.Duration;
import java.util.*;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ThreadLocalRandom;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

public final class OrbisPaperAgent extends JavaPlugin implements CommandExecutor, TabCompleter, Listener {

    // Config/runtime
    private String serverName;
    private String botBaseUrl;
    private String sharedSecret;
    private String keyId;
    private String configSigningSecret;
    private String configSigningKeyId;
    private String configBundlePath;
    private String configReportAppliedPath;
    private int configRefreshSeconds;
    private int configRefreshJitterSeconds;
    private volatile int activeConfigVersion = 0;
    private volatile String activeConfigHash = "";

    private int pollSeconds;
    private int maxActionsPerPoll;
    private int heartbeatSeconds;

    // Command throttle (prevents scheduling huge batches to run in one tick)
private boolean throttleEnabled;
private int maxCommandsPerTick;
private int commandQueueMaxSize;
private int commandTimeoutSeconds;

private final java.util.concurrent.ConcurrentLinkedQueue<QueuedCommand> commandQueue = new java.util.concurrent.ConcurrentLinkedQueue<>();
private volatile int commandQueueSize = 0;

private static final class QueuedCommand {
    final String command;
    final java.util.concurrent.CompletableFuture<Boolean> future;

    QueuedCommand(String command, java.util.concurrent.CompletableFuture<Boolean> future) {
        this.command = command;
        this.future = future;
    }
}

private List<String> denyPrefixes = List.of();
    private List<String> allowPrefixes = List.of();

    private Map<String, List<String>> macros = Map.of();

    private boolean whitelistApiEnabled;
    private int whitelistExactRemovalCap;

    // Optional backend-side join gate (defense-in-depth; disabled by default)
    private boolean joinGateEnabled;
    private boolean joinGateMaintenanceOnly;
    private boolean joinGateFailClosed;
    private int joinGateCacheSeconds;
    private String joinGateKickMessage;

    private String messagePrefix;
    private String msgOrbisagentUsage;
    private String msgReloaded;
    private String msgPong;
    private String msgHealthTitle;
    private String msgUnknownSubcommand;
    private String msgMaintenanceUsage;
    private String msgMaintenanceUpdating;
    private String msgMaintenanceState;
    private String msgMaintenanceFailure;

    private final Map<java.util.UUID, AccessCacheEntry> joinAccessCache = new java.util.concurrent.ConcurrentHashMap<>();

    private List<String> capabilities = List.of();

    // HTTP
    private HttpClient http;
    private final Gson gson = new Gson();

    // Robustness
    private final AtomicBoolean pollInFlight = new AtomicBoolean(false);
    private volatile long nextAllowedPollAtMs = 0L;
    private volatile int consecutivePollFailures = 0;
    private volatile long lastPollAttemptMs = 0L;
    private volatile long lastPollSuccessMs = 0L;
    private volatile String lastPollError = "";

    private volatile boolean heartbeatSupported = true;

    private ExecutedIdCache executed;

    @Override
    public void onEnable() {
        saveDefaultConfig();
        reloadAgentConfig();

        this.http = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(5))
                .version(HttpClient.Version.HTTP_1_1)
                .build();

        // executed_ids cache
        this.executed = new ExecutedIdCache(getDataFolder().toPath().resolve("executed_ids.txt"),
                getConfig().getInt("executedIdCacheSize", 1000));
        this.executed.load();

        // Events
        Bukkit.getPluginManager().registerEvents(this, this);

        // Commands
        if (getCommand("maintenance") != null) {
            getCommand("maintenance").setExecutor(this);
            getCommand("maintenance").setTabCompleter(this);
        }
        if (getCommand("orbisagent") != null) {
            getCommand("orbisagent").setExecutor(this);
            getCommand("orbisagent").setTabCompleter(this);
        }

        // Config bundle bootstrap + periodic refresh
        OrbisSchedulers.runAsyncNow(this, this::refreshConfigBundleSafe);
        OrbisSchedulers.runAsyncFixedRateSeconds(this, this::refreshConfigBundleSafe, 5L, Math.max(5L, configRefreshSeconds));

        // Poll loop
        OrbisSchedulers.runAsyncFixedRateSeconds(this, this::pollTickSafe, 1L, Math.max(1L, pollSeconds));

// Command throttle (runs on main thread)
        if (throttleEnabled) {
                        OrbisSchedulers.runGlobalFixedRateTicks(this, this::drainCommandQueueTick, 1L, 1L);
}

        // Optional heartbeat loop (best-effort)
        if (heartbeatSeconds > 0) {
                        OrbisSchedulers.runAsyncFixedRateSeconds(this, this::heartbeatTickSafe, 1L, heartbeatSeconds);
}

        getLogger().info("Enabled OrbisPaperAgent v" + getDescription().getVersion() + " for serverName=" + serverName);
    }

    @Override
    public void onDisable() {
        // Prevent duplicate timers after /reload and ensure Folia schedulers are stopped.
        OrbisSchedulers.cancelAll(this);
        try {
            if (executed != null) executed.save();
        } catch (Exception ignored) {}
        getLogger().info("Disabled OrbisPaperAgent.");
    }

    private void reloadAgentConfig() {
        reloadConfig();

        this.serverName = envOr("ORBIS_SERVER_NAME", getConfig().getString("serverName", "survival")).trim().toLowerCase();
        this.botBaseUrl = forceHttpsBaseUrl(envOr("ORBIS_BOT_URL", getConfig().getString("botBaseUrl", "https://127.0.0.1:8765")).trim());
        this.sharedSecret = envOr("ORBIS_SHARED_SECRET", getConfig().getString("sharedSecret", "CHANGE_ME")).trim();

        this.keyId = envOr("ORBIS_KEY_ID", getConfig().getString("keyId", "")).trim();
        this.configSigningKeyId = envOr("ORBIS_CONFIG_SIGNING_KEY_ID", getConfig().getString("configSigningKeyId", "config-v1")).trim();
        this.configSigningSecret = envOr("ORBIS_CONFIG_SIGNING_SECRET", getConfig().getString("configSigningSecret", this.sharedSecret)).trim();
        this.configBundlePath = getConfig().getString("configEndpoints.bundlePath", "/config/bundle/paper/{server}");
        this.configReportAppliedPath = getConfig().getString("configEndpoints.reportAppliedPath", "/config/report-applied");
        this.configRefreshSeconds = clamp(getConfig().getInt("configRefreshSeconds", 60), 5, 600);
        this.configRefreshJitterSeconds = clamp(getConfig().getInt("configRefreshJitterSeconds", 5), 0, 120);
        this.pollSeconds = clamp(getConfig().getInt("pollSeconds", 2), 1, 60);
        this.maxActionsPerPoll = clamp(getConfig().getInt("maxActionsPerPoll", 10), 1, 50);
        this.heartbeatSeconds = clamp(getConfig().getInt("heartbeatSeconds", 30), 0, 600);

        this.denyPrefixes = lowerList(getConfig().getStringList("commandDenylist"));
        this.allowPrefixes = lowerList(getConfig().getStringList("commandAllowlist"));

        // macros
        Map<String, List<String>> m = new HashMap<>();
        if (getConfig().isConfigurationSection("macros")) {
            var sec = getConfig().getConfigurationSection("macros");
            if (sec != null) {
                for (String key : sec.getKeys(false)) {
                    List<String> cmds = sec.getStringList(key);
                    if (cmds != null) {
                        m.put(key.trim().toLowerCase(), new ArrayList<>(cmds));
                    }
                }
            }
        }
        this.macros = Collections.unmodifiableMap(m);

        this.whitelistApiEnabled = getConfig().getBoolean("whitelistApi.enabled", true);
        this.whitelistExactRemovalCap = clamp(getConfig().getInt("whitelistApi.maxExactRemovals", 200), 0, 5000);

        this.joinGateEnabled = getConfig().getBoolean("joinGate.enabled", false);
        this.joinGateMaintenanceOnly = getConfig().getBoolean("joinGate.maintenanceOnly", true);
        this.joinGateFailClosed = getConfig().getBoolean("joinGate.failClosed", false);
        this.joinGateCacheSeconds = clamp(getConfig().getInt("joinGate.cacheSeconds", 10), 0, 120);
        this.joinGateKickMessage = getConfig().getString("joinGate.kickMessage", "Server is under maintenance.");

        this.messagePrefix = getConfig().getString("messages.prefix", "&8[&bOrbis&8]&r ");
        this.msgOrbisagentUsage = getConfig().getString("messages.orbisagentUsage", "&bOrbisAgent&7: /orbisagent <reload|health|ping>");
        this.msgReloaded = getConfig().getString("messages.reloaded", "&aReloaded OrbisPaperAgent config.");
        this.msgPong = getConfig().getString("messages.pong", "&aPong. serverName=&f{server}");
        this.msgHealthTitle = getConfig().getString("messages.healthTitle", "&bOrbisAgent Health");
        this.msgUnknownSubcommand = getConfig().getString("messages.unknownSubcommand", "&cUnknown subcommand.");
        this.msgMaintenanceUsage = getConfig().getString("messages.maintenanceUsage", "&cUsage: /maintenance [status|on|off|toggle] [reason...]");
        this.msgMaintenanceUpdating = getConfig().getString("messages.maintenanceUpdating", "&7Updating maintenance mode...");
        this.msgMaintenanceState = getConfig().getString("messages.maintenanceState", "&bMaintenance&7 for &f{server}&7: {state}");
        this.msgMaintenanceFailure = getConfig().getString("messages.maintenanceFailure", "&cMaintenance update failed: &7{error}");

        List<String> caps = lowerList(getConfig().getStringList("capabilities"));
        if (caps.isEmpty()) caps = defaultCapabilities();
        this.capabilities = caps;

        // Sanity
        if (serverName.isEmpty()) serverName = "survival";
        if (botBaseUrl.endsWith("/")) botBaseUrl = botBaseUrl.substring(0, botBaseUrl.length() - 1);

        getLogger().info("Config loaded: serverName=" + serverName + " botBaseUrl=" + botBaseUrl + " pollSeconds=" + pollSeconds);
    }

    private static String forceHttpsBaseUrl(String input) {
        if (input == null || input.isBlank()) return "https://127.0.0.1:8765";
        if (input.regionMatches(true, 0, "http://", 0, 7)) {
            return "https://" + input.substring(7);
        }
        return input;
    }

    private void refreshConfigBundleSafe() {
        try {
            refreshConfigBundle();
        } catch (Exception e) {
            getLogger().warning("config refresh failed: " + e.getMessage());
        }
    }

    private void refreshConfigBundle() throws Exception {
        String path = (configBundlePath == null || configBundlePath.isBlank() ? "/config/bundle/paper/{server}" : configBundlePath)
                .replace("{server}", url(serverName));
        URI uri = URI.create(botBaseUrl + path);
        HttpRequest req = signedRequest("GET", uri, new byte[0]).timeout(Duration.ofSeconds(8)).GET().build();
        HttpResponse<String> resp = http.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        if (resp.statusCode() != 200) {
            throw new IOException("bundle HTTP " + resp.statusCode());
        }

        JsonObject bundle = JsonParser.parseString(resp.body()).getAsJsonObject();
        if (!verifyBundleSignature(bundle)) {
            throw new IOException("invalid config signature/keyId");
        }

        JsonObject unsigned = bundle.deepCopy();
        unsigned.remove("signature");
        String hash = sha256Hex(canonicalJson(unsigned));

        int version = bundle.has("version") ? bundle.get("version").getAsInt() : 0;
        if (version <= 0) throw new IOException("invalid config version");

        applyRuntimeConfig(bundle);
        activeConfigVersion = version;
        activeConfigHash = hash;
        reportAppliedConfig();
    }

    private boolean verifyBundleSignature(JsonObject bundle) throws Exception {
        if (bundle == null || !bundle.has("signature") || !bundle.has("keyId")) return false;
        String kid = bundle.get("keyId").getAsString();
        if (!configSigningKeyId.equals(kid)) return false;
        String sig = bundle.get("signature").getAsString();
        JsonObject unsigned = bundle.deepCopy();
        unsigned.remove("signature");
        String expected = hmacHex(configSigningSecret, sha256Hex(canonicalJson(unsigned)));
        return expected.equalsIgnoreCase(sig);
    }

    private void applyRuntimeConfig(JsonObject bundle) {
        if (bundle == null) return;
        if (bundle.has("polling") && bundle.get("polling").isJsonObject()) {
            JsonObject polling = bundle.getAsJsonObject("polling");
            if (polling.has("intervalSeconds")) {
                this.pollSeconds = clamp(polling.get("intervalSeconds").getAsInt(), 1, 60);
            }
            if (polling.has("jitterSeconds")) {
                this.configRefreshJitterSeconds = clamp(polling.get("jitterSeconds").getAsInt(), 0, 120);
            }
        }

        if (bundle.has("endpoints") && bundle.get("endpoints").isJsonObject()) {
            JsonObject eps = bundle.getAsJsonObject("endpoints");
            this.configReportAppliedPath = getString(eps, "reportApplied", this.configReportAppliedPath);
        }
    }

    private void reportAppliedConfig() {
        try {
            JsonObject body = new JsonObject();
            body.addProperty("agentType", "paper");
            body.addProperty("server", serverName);
            body.addProperty("nodeId", InetAddress.getLocalHost().getHostName());
            body.addProperty("configVersion", activeConfigVersion);
            body.addProperty("configHash", activeConfigHash);
            body.addProperty("keyId", configSigningKeyId);
            JsonObject details = new JsonObject();
            details.addProperty("pluginVersion", getDescription().getVersion());
            details.addProperty("reportedAt", Instant.now().toString());
            body.add("details", details);

            byte[] bytes = gson.toJson(body).getBytes(StandardCharsets.UTF_8);
            URI uri = URI.create(botBaseUrl + configReportAppliedPath);
            HttpRequest req = signedRequest("POST", uri, bytes)
                    .timeout(Duration.ofSeconds(8))
                    .POST(HttpRequest.BodyPublishers.ofByteArray(bytes))
                    .build();
            http.send(req, HttpResponse.BodyHandlers.discarding());
        } catch (Exception ignored) {
        }
    }

    private byte[] canonicalJson(JsonObject obj) {
        JsonElement sorted = sortJson(obj);
        return gson.toJson(sorted).getBytes(StandardCharsets.UTF_8);
    }

    private JsonElement sortJson(JsonElement el) {
        if (el == null || el.isJsonNull()) return JsonNull.INSTANCE;
        if (el.isJsonArray()) {
            JsonArray arr = new JsonArray();
            for (JsonElement child : el.getAsJsonArray()) arr.add(sortJson(child));
            return arr;
        }
        if (!el.isJsonObject()) return el;
        JsonObject obj = el.getAsJsonObject();
        JsonObject out = new JsonObject();
        obj.keySet().stream().sorted().forEach(k -> out.add(k, sortJson(obj.get(k))));
        return out;
    }

    private void pollTickSafe() {
        try {
            pollTick();
        } catch (Exception e) {
            getLogger().warning("pollTick crashed: " + e.getMessage());
        }
    }

    private void heartbeatTickSafe() {
        try {
            sendHeartbeatIfSupported();
        } catch (Exception e) {
            // ignore
        }
    }

private void drainCommandQueueTick() {
    int limit = Math.max(1, maxCommandsPerTick);
    for (int i = 0; i < limit; i++) {
        QueuedCommand qc = commandQueue.poll();
        if (qc == null) return;
        commandQueueSize = Math.max(0, commandQueueSize - 1);

        try {
            boolean ok = Bukkit.dispatchCommand(Bukkit.getConsoleSender(), qc.command);
            qc.future.complete(ok);
        } catch (Throwable t) {
            qc.future.completeExceptionally(t);
        }
    }
}

    private void pollTick() {
        long now = System.currentTimeMillis();
        if (now < nextAllowedPollAtMs) return;
        if (!pollInFlight.compareAndSet(false, true)) return;

        lastPollAttemptMs = now;

        try {
            URI uri = URI.create(botBaseUrl + "/actions/poll/" + url(serverName) + "?limit=" + maxActionsPerPoll);
            HttpRequest req = signedRequest("GET", uri, new byte[0])
                    .timeout(Duration.ofSeconds(8))
                    .GET()
                    .build();

            HttpResponse<String> resp = http.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            int code = resp.statusCode();
            if (code != 200) {
                throw new IOException("HTTP " + code + ": " + trim(resp.body(), 200));
            }

            JsonObject root = JsonParser.parseString(resp.body()).getAsJsonObject();
            JsonArray actions = root.has("actions") ? root.getAsJsonArray("actions") : new JsonArray();

            // Success resets backoff
            consecutivePollFailures = 0;
            lastPollSuccessMs = now;
            lastPollError = "";

            if (actions.size() == 0) return;

            // Process sequentially (preserves ordering)
            for (JsonElement el : actions) {
                if (!el.isJsonObject()) continue;
                JsonObject a = el.getAsJsonObject();
                int id = a.has("id") ? a.get("id").getAsInt() : 0;
                String type = a.has("type") ? a.get("type").getAsString() : "";
                JsonObject payload = a.has("payload") && a.get("payload").isJsonObject() ? a.getAsJsonObject("payload") : new JsonObject();
                String traceId = getString(payload, "trace_id", getString(a, "trace_id", ""));

                if (id <= 0) continue;

                // Idempotency: if already executed, just ACK again.
                if (executed.contains(id)) {
                    ackAction(id, true, null, "already executed", traceId);
                    continue;
                }

                ActionResult res;
                try {
                    res = handleAction(type, payload);
                } catch (Exception ex) {
                    res = ActionResult.fail("Exception: " + ex.getMessage());
                }

                // Record handled id before acking so we never double-exec on ack failures.
                executed.add(id);

                ackAction(id, res.ok, res.error, res.result, traceId);
            }

        } catch (Exception e) {
            consecutivePollFailures++;
            lastPollError = e.getMessage() == null ? e.toString() : e.getMessage();

            long backoffMs = computeBackoffMs(consecutivePollFailures);
            nextAllowedPollAtMs = System.currentTimeMillis() + backoffMs;

            if (consecutivePollFailures == 1 || consecutivePollFailures % 10 == 0) {
                getLogger().warning("Poll failed (" + consecutivePollFailures + "): " + lastPollError + " | backing off " + backoffMs + "ms");
            }

        } finally {
            pollInFlight.set(false);
        }
    }

    private long computeBackoffMs(int failures) {
        // Exponential backoff with jitter, capped.
        long base = (long) (1000L * Math.min(60, Math.pow(2, Math.min(10, failures))));
        long jitter = ThreadLocalRandom.current().nextLong(0, 750);
        return Math.min(60_000L, base) + jitter;
    }

    private ActionResult handleAction(String typeRaw, JsonObject payload) throws Exception {
        String type = (typeRaw == null ? "" : typeRaw).trim().toUpperCase(Locale.ROOT);

        switch (type) {
            case "EXEC" -> {
                String cmd = getString(payload, "command", "");
                boolean breakGlass = getBool(payload, "break_glass", false);
                return execCommand(cmd, breakGlass);
            }
            case "EXEC_BATCH" -> {
                boolean breakGlass = getBool(payload, "break_glass", false);
                if (payload.has("commands") && payload.get("commands").isJsonArray()) {
                    List<String> cmds = new ArrayList<>();
                    for (JsonElement ce : payload.getAsJsonArray("commands")) {
                        if (ce.isJsonPrimitive()) cmds.add(ce.getAsString());
                    }
                    return execBatch(cmds, breakGlass);
                }
                return ActionResult.fail("Missing commands[]");
            }
            case "MACRO" -> {
                String name = getString(payload, "name", getString(payload, "macro", "")).trim().toLowerCase();
                boolean breakGlass = getBool(payload, "break_glass", false);
                JsonObject args = payload.has("args") && payload.get("args").isJsonObject() ? payload.getAsJsonObject("args") : new JsonObject();
                return execMacro(name, args, breakGlass);
            }
            case "BAN" -> {
                return ban(payload);
            }
            case "UNBAN" -> {
                return unban(payload);
            }
            case "WHITELIST_SYNC", "WHITELIST_SET" -> {
                return whitelistSync(payload);
            }
            case "RENAME_PLAYER" -> {
                return renamePlayer(payload);
            }
            default -> {
                // Future-compat: try to interpret unknown action types.
                if (payload.has("command")) {
                    return execCommand(getString(payload, "command", ""), getBool(payload, "break_glass", false));
                }
                if (payload.has("commands") && payload.get("commands").isJsonArray()) {
                    List<String> cmds = new ArrayList<>();
                    for (JsonElement ce : payload.getAsJsonArray("commands")) {
                        if (ce.isJsonPrimitive()) cmds.add(ce.getAsString());
                    }
                    return execBatch(cmds, getBool(payload, "break_glass", false));
                }
                return ActionResult.fail("Unsupported action type: " + type);
            }
        }
    }

    // ----------------------- Action handlers -----------------------

    private ActionResult execCommand(String command, boolean breakGlass) throws Exception {
        String cmd = (command == null ? "" : command).trim();
        if (cmd.isEmpty()) return ActionResult.fail("Empty command");

        // Remove leading slash
        if (cmd.startsWith("/")) cmd = cmd.substring(1);

        String lc = cmd.toLowerCase(Locale.ROOT);
        if (isHardDenied(lc) || isDenied(lc)) {
            return ActionResult.fail("Command denied by policy");
        }
        if (!breakGlass && !allowPrefixes.isEmpty() && !startsWithAny(lc, allowPrefixes)) {
            return ActionResult.fail("Command not in allowlist");
        }

        CompletableFuture<Boolean> fut = new CompletableFuture<>();
String finalCmd = cmd;

if (throttleEnabled) {
    if (commandQueueSize >= commandQueueMaxSize) {
        return ActionResult.fail("Command queue full (try again shortly)");
    }
    commandQueue.add(new QueuedCommand(finalCmd, fut));
    commandQueueSize++;
} else {
    OrbisSchedulers.runGlobalNow(this, () -> {
        try {
            boolean ok = Bukkit.dispatchCommand(Bukkit.getConsoleSender(), finalCmd);
            fut.complete(ok);
        } catch (Throwable t) {
            fut.completeExceptionally(t);
        }
    });
}

boolean ok = fut.get(commandTimeoutSeconds, TimeUnit.SECONDS);
        return ok ? ActionResult.ok("ran: " + trim(finalCmd, 160)) : ActionResult.fail("Command returned false");
    }

    private ActionResult execBatch(List<String> commands, boolean breakGlass) throws Exception {
        if (commands == null || commands.isEmpty()) return ActionResult.fail("Empty batch");
        int okCount = 0;
        List<String> errs = new ArrayList<>();
        for (String c : commands) {
            ActionResult r = execCommand(c, breakGlass);
            if (r.ok) okCount++;
            else errs.add(trim(r.error == null ? "failed" : r.error, 120));
        }
        if (errs.isEmpty()) return ActionResult.ok("batch ok (" + okCount + ")");
        return ActionResult.fail("batch partial: ok=" + okCount + " err=" + String.join(" | ", errs));
    }

    private ActionResult execMacro(String macroName, JsonObject args, boolean breakGlass) throws Exception {
        if (macroName == null || macroName.isEmpty()) return ActionResult.fail("Missing macro name");
        List<String> cmds = macros.get(macroName);
        if (cmds == null || cmds.isEmpty()) return ActionResult.fail("Unknown macro: " + macroName);

        Map<String, String> ph = new HashMap<>();
        ph.put("server", serverName);
        if (args != null) {
            for (Map.Entry<String, JsonElement> e : args.entrySet()) {
                if (e.getValue() != null && e.getValue().isJsonPrimitive()) {
                    ph.put(e.getKey(), e.getValue().getAsString());
                }
            }
        }

        // Arg0/arg1 support if args contains a list-like "argv" array
        if (args != null && args.has("argv") && args.get("argv").isJsonArray()) {
            int i = 0;
            for (JsonElement a : args.getAsJsonArray("argv")) {
                if (a.isJsonPrimitive()) {
                    ph.put("arg" + i, a.getAsString());
                    i++;
                }
            }
        }

        List<String> expanded = new ArrayList<>();
        for (String c : cmds) {
            expanded.add(applyPlaceholders(c, ph));
        }
        return execBatch(expanded, breakGlass);
    }

    private ActionResult ban(JsonObject payload) throws Exception {
        String reason = getString(payload, "reason", "");
        UUID uuid = parseUuid(getString(payload, "uuid", ""));
        String name = getString(payload, "name", "");

        OfflinePlayer target = null;
        if (uuid != null) target = Bukkit.getOfflinePlayer(uuid);
        else if (!name.isEmpty()) target = Bukkit.getOfflinePlayer(name);

        if (target == null || target.getName() == null) {
            // fallback: run command
            if (!name.isEmpty()) {
                return execCommand("ban " + name + (reason.isEmpty() ? "" : " " + reason), true);
            }
            return ActionResult.fail("Missing target");
        }

        String tName = target.getName();
        OrbisSchedulers.runGlobalNow(this, () -> {
            Bukkit.getBanList(org.bukkit.BanList.Type.NAME)
                    .addBan(tName, reason.isEmpty() ? null : reason, null, "orbis");
            Player online = Bukkit.getPlayerExact(tName);
            if (online != null) {
                online.kickPlayer(reason.isEmpty() ? "Banned" : reason);
            }
        });

        return ActionResult.ok("banned: " + tName);
    }

    private ActionResult unban(JsonObject payload) throws Exception {
        UUID uuid = parseUuid(getString(payload, "uuid", ""));
        String name = getString(payload, "name", "");

        OfflinePlayer target = null;
        if (uuid != null) target = Bukkit.getOfflinePlayer(uuid);
        else if (!name.isEmpty()) target = Bukkit.getOfflinePlayer(name);

        String tName = target != null ? target.getName() : null;
        if (tName == null || tName.isEmpty()) {
            if (!name.isEmpty()) {
                return execCommand("pardon " + name, true);
            }
            return ActionResult.fail("Missing target");
        }

        String finalName = tName;
        OrbisSchedulers.runGlobalNow(this, () -> {
            Bukkit.getBanList(org.bukkit.BanList.Type.NAME).pardon(finalName);
        });

        return ActionResult.ok("unbanned: " + finalName);
    }

    private ActionResult whitelistSync(JsonObject payload) throws Exception {
        if (!whitelistApiEnabled) {
            // fallback to command-based behavior
            boolean enabled = getBool(payload, "enabled", true);
            return execCommand("whitelist " + (enabled ? "on" : "off"), true);
        }

        boolean enabled = getBool(payload, "enabled", true);
        boolean exact = getBool(payload, "exact", false);

        Set<String> allowNames = new HashSet<>();
        Set<UUID> allowUuids = new HashSet<>();

        List<String> add = getStringList(payload, "add");
        for (String s : add) {
            UUID u = parseUuid(s);
            if (u != null) allowUuids.add(u);
            else if (!s.isBlank()) allowNames.add(s.trim());
        }

        List<String> remove = getStringList(payload, "remove");

        CompletableFuture<ActionResult> fut = new CompletableFuture<>();
        OrbisSchedulers.runGlobalNow(this, () -> {
            try {
                Bukkit.setWhitelist(enabled);

                int added = 0;
                for (UUID u : allowUuids) {
                    OfflinePlayer op = Bukkit.getOfflinePlayer(u);
                    op.setWhitelisted(true);
                    added++;
                }
                for (String n : allowNames) {
                    OfflinePlayer op = Bukkit.getOfflinePlayer(n);
                    op.setWhitelisted(true);
                    added++;
                }

                int removed = 0;
                for (String r : remove) {
                    if (r == null || r.isBlank()) continue;
                    UUID u = parseUuid(r);
                    OfflinePlayer op = (u != null) ? Bukkit.getOfflinePlayer(u) : Bukkit.getOfflinePlayer(r.trim());
                    op.setWhitelisted(false);
                    removed++;
                }

                int exactRemoved = 0;
                if (exact && whitelistExactRemovalCap > 0) {
                    // If exact=true, remove any whitelisted players not in the allow set.
                    for (OfflinePlayer op : Bukkit.getWhitelistedPlayers()) {
                        if (exactRemoved >= whitelistExactRemovalCap) break;
                        UUID uid = op.getUniqueId();
                        String nm = op.getName();
                        boolean ok = (uid != null && allowUuids.contains(uid)) || (nm != null && allowNames.contains(nm));
                        if (!ok) {
                            op.setWhitelisted(false);
                            exactRemoved++;
                        }
                    }
                }

                fut.complete(ActionResult.ok("whitelist: " + (enabled ? "on" : "off") + " add=" + added + " remove=" + removed + " exact_removed=" + exactRemoved));
            } catch (Throwable t) {
                fut.complete(ActionResult.fail("whitelist error: " + t.getMessage()));
            }
        });

        return fut.get(10, TimeUnit.SECONDS);
    }

    /**
     * Phase 5: rename_player action handler.
     * Migrates Paper-side player data files, LuckPerms UUID mappings, and logs
     * the rename for GriefDefender/GriefPrevention claim migration.
     *
     * Payload: { old_name, new_name, old_uuid, new_uuid }
     */
    private ActionResult renamePlayer(JsonObject payload) throws Exception {
        String oldName = getString(payload, "old_name", "");
        String newName = getString(payload, "new_name", "");
        String oldUuidStr = getString(payload, "old_uuid", "");
        String newUuidStr = getString(payload, "new_uuid", "");

        if (oldName.isBlank() || newName.isBlank()) {
            return ActionResult.fail("rename_player: old_name and new_name are required");
        }

        getLogger().info("[OrbisAgent] rename_player: " + oldName + " -> " + newName
                + " (old_uuid=" + oldUuidStr + ", new_uuid=" + newUuidStr + ")");

        StringBuilder log = new StringBuilder();
        log.append("rename_player: ").append(oldName).append(" -> ").append(newName).append(";");

        CompletableFuture<ActionResult> fut = new CompletableFuture<>();
        OrbisSchedulers.runGlobalNow(this, () -> {
            try {
                // 1. Migrate player .dat files in the world directories
                java.io.File worldContainer = Bukkit.getWorldContainer();
                for (org.bukkit.World world : Bukkit.getWorlds()) {
                    java.io.File playerDataDir = new java.io.File(world.getWorldFolder(), "playerdata");
                    if (!playerDataDir.exists()) continue;
                    // Attempt to rename by old UUID if present
                    if (!oldUuidStr.isBlank()) {
                        java.io.File oldDat = new java.io.File(playerDataDir, oldUuidStr + ".dat");
                        java.io.File oldDatOld = new java.io.File(playerDataDir, oldUuidStr + ".dat_old");
                        java.io.File newDat = new java.io.File(playerDataDir, newUuidStr + ".dat");
                        if (oldDat.exists() && !newDat.exists()) {
                            boolean renamed = oldDat.renameTo(newDat);
                            if (renamed) {
                                log.append(" dat_migrated=").append(world.getName()).append(";");
                            } else {
                                log.append(" dat_migrate_failed=").append(world.getName()).append(";");
                                getLogger().warning("[OrbisAgent] rename_player: failed to rename "
                                    + oldDat.getPath() + " -> " + newDat.getPath());
                            }
                        }
                        if (oldDatOld.exists()) {
                            boolean renamedOld = oldDatOld.renameTo(new java.io.File(playerDataDir, newUuidStr + ".dat_old"));
                            if (!renamedOld) {
                                getLogger().warning("[OrbisAgent] rename_player: failed to rename dat_old for " + world.getName());
                            }
                        }
                    }
                }

                // 2. LuckPerms UUID remapping (if LuckPerms API is available on Paper)
                try {
                    net.luckperms.api.LuckPerms lp = net.luckperms.api.LuckPermsProvider.get();
                    if (!oldUuidStr.isBlank() && !newUuidStr.isBlank()) {
                        java.util.UUID oldUuid = java.util.UUID.fromString(oldUuidStr);
                        java.util.UUID newUuid = java.util.UUID.fromString(newUuidStr);
                        lp.getUserManager().loadUser(oldUuid).thenAccept(user -> {
                            if (user != null) {
                                // Clone nodes to new UUID user
                                lp.getUserManager().loadUser(newUuid).thenAccept(newUser -> {
                                    if (newUser != null) {
                                        user.data().toCollection().forEach(node -> newUser.data().add(node));
                                        lp.getUserManager().saveUser(newUser);
                                    }
                                });
                            }
                        }).get(5, TimeUnit.SECONDS);
                        log.append(" luckperms_migrated=true;");
                    }
                } catch (Throwable lpEx) {
                    log.append(" luckperms_skipped=").append(lpEx.getMessage()).append(";");
                }

                // 3. Log rename for GriefDefender/GriefPrevention manual migration
                // (Full API integration requires those plugins' APIs as compile deps;
                //  log here so admins can perform the migration manually.)
                getLogger().warning("[OrbisAgent] rename_player: GriefDefender/GriefPrevention claim data"
                        + " for " + oldName + " (" + oldUuidStr + ") must be manually migrated to "
                        + newName + " (" + newUuidStr + ").");
                log.append(" grief_data=manual_migration_required;");

                fut.complete(ActionResult.ok(log.toString()));
            } catch (Throwable t) {
                fut.complete(ActionResult.fail("rename_player error: " + t.getMessage()));
            }
        });

        return fut.get(30, TimeUnit.SECONDS);
    }

    private void ackAction(int id, boolean ok, String error, String result, String traceId) {
        try {
            JsonObject body = new JsonObject();
            body.addProperty("id", id);
            body.addProperty("ok", ok);
            if (error != null && !error.isEmpty()) body.addProperty("error", trim(error, 500));
            if (result != null && !result.isEmpty()) body.addProperty("result", trim(result, 1000));
            if (traceId != null && !traceId.isBlank()) body.addProperty("trace_id", trim(traceId, 120));

            byte[] bytes = gson.toJson(body).getBytes(StandardCharsets.UTF_8);
            URI uri = URI.create(botBaseUrl + "/actions/ack");
            HttpRequest req = signedRequest("POST", uri, bytes)
                    .timeout(Duration.ofSeconds(8))
                    .POST(HttpRequest.BodyPublishers.ofByteArray(bytes))
                    .header("Content-Type", "application/json")
                    .build();

            http.send(req, HttpResponse.BodyHandlers.discarding());

        } catch (Exception e) {
            // Best-effort. We'll ACK again next lease due to executed-id cache.
            if (consecutivePollFailures == 0) {
                getLogger().warning("ACK failed for id=" + id + ": " + e.getMessage());
            }
        }
    }

    private void sendHeartbeatIfSupported() {
        if (!heartbeatSupported) return;

        try {
            JsonObject body = new JsonObject();
            body.addProperty("server", serverName);
            body.addProperty("ts", System.currentTimeMillis() / 1000L);
            body.add("capabilities", gson.toJsonTree(capabilities));
            body.addProperty("version", getDescription().getVersion());

            var metrics = collectMetrics();
            body.add("metrics", metrics);

            byte[] bytes = gson.toJson(body).getBytes(StandardCharsets.UTF_8);
            URI uri = URI.create(botBaseUrl + "/agent/heartbeat");

            HttpRequest req = signedRequest("POST", uri, bytes)
                    .timeout(Duration.ofSeconds(6))
                    .POST(HttpRequest.BodyPublishers.ofByteArray(bytes))
                    .header("Content-Type", "application/json")
                    .build();

            HttpResponse<String> resp = http.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            if (resp.statusCode() == 404) {
                heartbeatSupported = false;
                getLogger().info("Cloud has no /agent/heartbeat endpoint (disabling heartbeat pings).");
            }

        } catch (Exception e) {
            // ignore noisy heartbeat errors
        }
    }

    // ----------------------- Commands -----------------------

    @Override
    public boolean onCommand(CommandSender sender, Command command, String label, String[] args) {
        String name = command.getName().toLowerCase(Locale.ROOT);

        if (name.equals("orbisagent")) {
            return handleOrbisAgent(sender, args);
        }
        if (name.equals("maintenance")) {
            return handleMaintenance(sender, args);
        }

        return false;
    }

    private boolean handleOrbisAgent(CommandSender sender, String[] args) {
        if (args.length == 0) {
            sender.sendMessage(msg(msgOrbisagentUsage));
            return true;
        }

        String sub = args[0].toLowerCase(Locale.ROOT);
        switch (sub) {
            case "reload" -> {
                reloadAgentConfig();
                sender.sendMessage(msg(msgReloaded));
                return true;
            }
            case "ping" -> {
                sender.sendMessage(msg(msgPong, Map.of("server", serverName)));
                return true;
            }
            case "health" -> {
                sender.sendMessage(msg(msgHealthTitle));
                sender.sendMessage(color("&7server: &f" + serverName));
                sender.sendMessage(color("&7last poll attempt: &f" + fmtAgo(lastPollAttemptMs)));
                sender.sendMessage(color("&7last poll success: &f" + fmtAgo(lastPollSuccessMs)));
                sender.sendMessage(color("&7failures: &f" + consecutivePollFailures));
                if (lastPollError != null && !lastPollError.isEmpty()) {
                    sender.sendMessage(color("&7last error: &c" + lastPollError));
                }
                sender.sendMessage(color("&7executed cache: &f" + executed.size()));
                return true;
            }
        }

        sender.sendMessage(msg(msgUnknownSubcommand));
        return true;
    }

    private boolean handleMaintenance(CommandSender sender, String[] args) {
        String mode = (args.length >= 1) ? args[0].toLowerCase(Locale.ROOT) : "status";
        if (!(mode.equals("status") || mode.equals("on") || mode.equals("off") || mode.equals("toggle"))) {
            sender.sendMessage(msg(msgMaintenanceUsage));
            return true;
        }

        String reason = "";
        if (args.length >= 2) {
            reason = String.join(" ", Arrays.copyOfRange(args, 1, args.length)).trim();
        }

        String actorUuid = "";
        if (sender instanceof Player p) {
            actorUuid = p.getUniqueId().toString();
        }

        String finalReason = reason;
        String finalActorUuid = actorUuid;

        sender.sendMessage(msg(msgMaintenanceUpdating));

        OrbisSchedulers.runAsyncNow(this, () -> {
            try {
                JsonObject body = new JsonObject();
                body.addProperty("server", serverName);
                body.addProperty("mode", mode);
                if (!finalActorUuid.isEmpty()) body.addProperty("actor_uuid", finalActorUuid);
                if (!finalReason.isEmpty()) body.addProperty("reason", finalReason);

                byte[] bytes = gson.toJson(body).getBytes(StandardCharsets.UTF_8);
                URI uri = URI.create(botBaseUrl + "/maintenance/mode");

                HttpRequest req = signedRequest("POST", uri, bytes)
                        .timeout(Duration.ofSeconds(8))
                        .POST(HttpRequest.BodyPublishers.ofByteArray(bytes))
                        .header("Content-Type", "application/json")
                        .build();

                HttpResponse<String> resp = http.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
                if (resp.statusCode() != 200) {
                    throw new IOException("HTTP " + resp.statusCode() + ": " + trim(resp.body(), 200));
                }

                JsonObject out = JsonParser.parseString(resp.body()).getAsJsonObject();
                boolean maint = out.has("maintenance") && out.get("maintenance").getAsBoolean();

                String state = maint ? "&aON" : "&cOFF";
                String okMessage = msg(msgMaintenanceState, Map.of("server", serverName, "state", state));
                OrbisSchedulers.runGlobalNow(this, () -> sender.sendMessage(okMessage));

            } catch (Exception e) {
                String errMessage = msg(msgMaintenanceFailure, Map.of("error", e.getMessage() == null ? "unknown" : e.getMessage()));
                OrbisSchedulers.runGlobalNow(this, () -> sender.sendMessage(errMessage));
            }
        });

        return true;
    }

    @Override
    public List<String> onTabComplete(CommandSender sender, Command cmd, String alias, String[] args) {
        String name = cmd.getName().toLowerCase(Locale.ROOT);
        if (name.equals("maintenance")) {
            if (args.length == 1) {
                return prefixMatches(args[0], List.of("status", "on", "off", "toggle"));
            }
        }
        if (name.equals("orbisagent")) {
            if (args.length == 1) {
                return prefixMatches(args[0], List.of("reload", "health", "ping"));
            }
        }
        return Collections.emptyList();
    }

    

    // ----------------------- Optional join gate -----------------------

    @EventHandler
    public void onAsyncPreLogin(AsyncPlayerPreLoginEvent event) {
        if (!joinGateEnabled) return;
        java.util.UUID uuid = event.getUniqueId();

        AccessDecision d = getJoinAccessDecision(uuid);
        if (d == null) {
            if (joinGateFailClosed) {
                event.disallow(AsyncPlayerPreLoginEvent.Result.KICK_OTHER, ChatColor.RED + joinGateKickMessage);
            }
            return;
        }

        if (joinGateMaintenanceOnly && !d.maintenance) {
            // Only enforce during maintenance.
            return;
        }

        if (!d.allowed) {
            event.disallow(AsyncPlayerPreLoginEvent.Result.KICK_OTHER, ChatColor.RED + joinGateKickMessage);
        }
    }

    private AccessDecision getJoinAccessDecision(java.util.UUID uuid) {
        long now = System.currentTimeMillis();
        AccessCacheEntry cached = joinAccessCache.get(uuid);
        if (cached != null && cached.expiresAtMs > now) {
            return cached.decision;
        }

        try {
            AccessDecision d = fetchAccess(uuid);
            if (joinGateCacheSeconds > 0) {
                joinAccessCache.put(uuid, new AccessCacheEntry(d, now + (joinGateCacheSeconds * 1000L)));
            }
            return d;
        } catch (Exception e) {
            return null;
        }
    }

    private AccessDecision fetchAccess(java.util.UUID uuid) throws Exception {
        URI uri = URI.create(botBaseUrl + "/access/" + url(serverName) + "/" + url(uuid.toString()));
        HttpRequest req = signedRequest("GET", uri, new byte[0])
                .timeout(Duration.ofSeconds(6))
                .GET()
                .build();

        HttpResponse<String> resp = http.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        if (resp.statusCode() != 200) {
            throw new IOException("HTTP " + resp.statusCode());
        }

        JsonObject root = JsonParser.parseString(resp.body()).getAsJsonObject();
        boolean allowed = root.has("allowed") && root.get("allowed").getAsBoolean();
        boolean maintenance = root.has("maintenance") && root.get("maintenance").getAsBoolean();
        return new AccessDecision(allowed, maintenance);
    }

    public CompletableFuture<JsonObject> makeSignedApiCall(String method, String path, JsonObject payload) {
        try {
            byte[] bodyBytes = payload == null
                    ? new byte[0]
                    : gson.toJson(payload).getBytes(StandardCharsets.UTF_8);
            URI uri = URI.create(botBaseUrl + path);

            HttpRequest.Builder requestBuilder = signedRequest(method, uri, bodyBytes)
                    .timeout(Duration.ofSeconds(8))
                    .header("Accept", "application/json");

            if (bodyBytes.length == 0) {
                requestBuilder.method(method, HttpRequest.BodyPublishers.noBody());
            } else {
                requestBuilder.header("Content-Type", "application/json")
                        .method(method, HttpRequest.BodyPublishers.ofByteArray(bodyBytes));
            }

            return http.sendAsync(requestBuilder.build(), HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8))
                    .thenCompose(resp -> {
                        int status = resp.statusCode();
                        String responseBody = resp.body();
                        if (status < 200 || status >= 300) {
                            return CompletableFuture.failedFuture(
                                    new IOException("HTTP " + status + " from " + path + ": " + trim(responseBody, 500))
                            );
                        }

                        try {
                            return CompletableFuture.completedFuture(JsonParser.parseString(responseBody).getAsJsonObject());
                        } catch (RuntimeException parseError) {
                            return CompletableFuture.failedFuture(
                                    new IOException("Invalid JSON response from " + path + ": " + trim(responseBody, 500), parseError)
                            );
                        }
                    });
        } catch (Exception e) {
            return CompletableFuture.failedFuture(e);
        }
    }
// ----------------------- Signing + metrics headers -----------------------

    private HttpRequest.Builder signedRequest(String method, URI uri, byte[] bodyBytes) throws Exception {
        long ts = System.currentTimeMillis() / 1000L;
        String nonce = randomHex(16);
        String bodyHash = sha256Hex(bodyBytes);

        String path = uri.getRawPath();
        if (uri.getRawQuery() != null && !uri.getRawQuery().isEmpty()) {
            path = path + "?" + uri.getRawQuery();
        }

        String canon = ts + "." + nonce + "." + method.toUpperCase(Locale.ROOT) + "." + path + "." + bodyHash;
        String sig = hmacHex(sharedSecret, canon);

        HttpRequest.Builder b = HttpRequest.newBuilder(uri);
if (keyId != null && !keyId.isBlank()) {
    b.header("X-Orbis-KeyId", keyId);
}
b.header("X-Orbis-Ts", String.valueOf(ts))
        .header("X-Orbis-Nonce", nonce)
        .header("X-Orbis-Sig", sig);

        // Metrics headers used by Cloud /status
        attachMetricsHeaders(b);

        return b;
    }

    private void attachMetricsHeaders(HttpRequest.Builder b) {
        try {
            int online = Bukkit.getOnlinePlayers().size();
            int max = Bukkit.getMaxPlayers();
            b.header("x-orbis-players", online + "/" + max);

            double tps = getTps1m();
            if (tps > 0) b.header("x-orbis-tps", String.format(Locale.ROOT, "%.2f", tps));

            double mspt = getMspt();
            if (mspt > 0) b.header("x-orbis-mspt", String.format(Locale.ROOT, "%.2f", mspt));

            String ver = "paper-agent/" + getDescription().getVersion() + " paper/" + Bukkit.getServer().getVersion();
            b.header("x-orbis-version", trim(ver, 120));

            if (!capabilities.isEmpty()) {
                b.header("x-orbis-caps", String.join(",", capabilities));
            }

        } catch (Throwable ignored) {
        }
    }

    private JsonObject collectMetrics() {
        JsonObject o = new JsonObject();
        try {
            o.addProperty("players", Bukkit.getOnlinePlayers().size());
            o.addProperty("max", Bukkit.getMaxPlayers());
            double tps = getTps1m();
            if (tps > 0) o.addProperty("tps", tps);
            double mspt = getMspt();
            if (mspt > 0) o.addProperty("mspt", mspt);
        } catch (Throwable ignored) {}
        return o;
    }

    private double getTps1m() {
        try {
            // Paper provides Bukkit.getTPS()
            double[] tps = Bukkit.getTPS();
            if (tps != null && tps.length > 0) return tps[0];
        } catch (Throwable ignored) {}
        return -1;
    }

    private double getMspt() {
        try {
            // Paper provides Server.getAverageTickTime() (ms)
            return Bukkit.getServer().getAverageTickTime();
        } catch (Throwable ignored) {}
        return -1;
    }

    // ----------------------- Utilities -----------------------

    private static String envOr(String key, String fallback) {
        String v = System.getenv(key);
        if (v == null) return fallback;
        v = v.trim();
        return v.isEmpty() ? fallback : v;
    }

    private static int clamp(int v, int min, int max) {
        return Math.max(min, Math.min(max, v));
    }

    private static List<String> lowerList(List<String> in) {
        if (in == null) return List.of();
        List<String> out = new ArrayList<>(in.size());
        for (String s : in) {
            if (s == null) continue;
            String t = s.trim().toLowerCase(Locale.ROOT);
            if (!t.isEmpty()) out.add(t);
        }
        return Collections.unmodifiableList(out);
    }

private List<String> defaultCapabilities() {
    List<String> caps = new ArrayList<>();
    // Core action types
    caps.add("exec");
    caps.add("exec_batch");
    caps.add("macro");
    caps.add("ban");
    caps.add("unban");
    // Whitelist/maintenance hardening
    caps.add("whitelist_sync");
    caps.add("whitelist_set");
    caps.add("maintenance_cmd");
    if (whitelistApiEnabled) caps.add("whitelist_api");
    // Join gate (optional)
    if (joinGateEnabled) caps.add("join_gate");
    // Platform features
    caps.add("signed_v2");
    caps.add("heartbeat");
    return Collections.unmodifiableList(caps);
}


    private static String url(String s) {
        try {
            return URLEncoder.encode(s, StandardCharsets.UTF_8);
        } catch (Exception e) {
            return s;
        }
    }

    private static String getString(JsonObject o, String key, String def) {
        if (o == null || key == null) return def;
        if (!o.has(key)) return def;
        JsonElement e = o.get(key);
        if (e == null || !e.isJsonPrimitive()) return def;
        return e.getAsString();
    }

    private static boolean getBool(JsonObject o, String key, boolean def) {
        if (o == null || key == null) return def;
        if (!o.has(key)) return def;
        JsonElement e = o.get(key);
        if (e == null) return def;
        if (e.isJsonPrimitive()) {
            JsonPrimitive p = e.getAsJsonPrimitive();
            if (p.isBoolean()) return p.getAsBoolean();
            if (p.isString()) return Boolean.parseBoolean(p.getAsString());
            if (p.isNumber()) return p.getAsInt() != 0;
        }
        return def;
    }

    private static List<String> getStringList(JsonObject o, String key) {
        if (o == null || key == null) return List.of();
        if (!o.has(key) || !o.get(key).isJsonArray()) return List.of();
        List<String> out = new ArrayList<>();
        for (JsonElement e : o.getAsJsonArray(key)) {
            if (e != null && e.isJsonPrimitive()) {
                String s = e.getAsString();
                if (s != null && !s.isBlank()) out.add(s.trim());
            }
        }
        return out;
    }

    private static UUID parseUuid(String s) {
        try {
            if (s == null) return null;
            String t = s.trim();
            if (t.isEmpty()) return null;
            return UUID.fromString(t);
        } catch (Exception e) {
            return null;
        }
    }

    private static boolean isHardDenied(String lc) {
        String t = lc.trim();
        return t.equals("stop") || t.equals("minecraft:stop") ||
                t.equals("reload") || t.equals("bukkit:reload") || t.equals("paper:reload");
    }

    private boolean isDenied(String lc) {
        return startsWithAny(lc, denyPrefixes);
    }

    private static boolean startsWithAny(String lc, List<String> prefixes) {
        for (String p : prefixes) {
            if (lc.startsWith(p)) return true;
        }
        return false;
    }

    private static String trim(String s, int max) {
        if (s == null) return "";
        String t = s.trim();
        if (t.length() <= max) return t;
        return t.substring(0, max);
    }

    private static String randomHex(int bytes) {
        byte[] b = new byte[bytes];
        ThreadLocalRandom.current().nextBytes(b);
        StringBuilder sb = new StringBuilder(bytes * 2);
        for (byte x : b) {
            sb.append(String.format(Locale.ROOT, "%02x", x));
        }
        return sb.toString();
    }

    private static String sha256Hex(byte[] body) throws Exception {
        MessageDigest d = MessageDigest.getInstance("SHA-256");
        byte[] out = d.digest(body == null ? new byte[0] : body);
        StringBuilder sb = new StringBuilder(out.length * 2);
        for (byte x : out) {
            sb.append(String.format(Locale.ROOT, "%02x", x));
        }
        return sb.toString();
    }

    private static String hmacHex(String secret, String message) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        byte[] out = mac.doFinal(message.getBytes(StandardCharsets.UTF_8));
        StringBuilder sb = new StringBuilder(out.length * 2);
        for (byte x : out) {
            sb.append(String.format(Locale.ROOT, "%02x", x));
        }
        return sb.toString();
    }

    private static String applyPlaceholders(String template, Map<String, String> ph) {
        if (template == null) return "";
        String out = template;
        for (Map.Entry<String, String> e : ph.entrySet()) {
            String k = e.getKey();
            String v = e.getValue();
            if (k == null || v == null) continue;
            out = out.replace("{" + k + "}", v);
        }
        return out;
    }

    private String msg(String template) {
        return msg(template, Map.of());
    }

    private String msg(String template, Map<String, String> placeholders) {
        String merged = applyPlaceholders(template == null ? "" : template, placeholders);
        return color((messagePrefix == null ? "" : messagePrefix) + merged);
    }

    private static String color(String s) {
        return ChatColor.translateAlternateColorCodes('&', s);
    }

    private static String fmtAgo(long ms) {
        if (ms <= 0) return "never";
        long sec = Math.max(0, (System.currentTimeMillis() - ms) / 1000);
        if (sec < 60) return sec + "s ago";
        long min = sec / 60;
        if (min < 60) return min + "m ago";
        long hr = min / 60;
        return hr + "h ago";
    }

    private static List<String> prefixMatches(String raw, List<String> opts) {
        String p = raw == null ? "" : raw.toLowerCase(Locale.ROOT);
        List<String> out = new ArrayList<>();
        for (String o : opts) {
            if (o.startsWith(p)) out.add(o);
        }
        return out;
    }

    // ----------------------- Types -----------------------

    private record AccessDecision(boolean allowed, boolean maintenance) {}

    private record AccessCacheEntry(AccessDecision decision, long expiresAtMs) {}

    private record ActionResult(boolean ok, String result, String error) {
        static ActionResult ok(String result) { return new ActionResult(true, result, null); }
        static ActionResult fail(String error) { return new ActionResult(false, null, error); }
    }

    // ----------------------- ExecutedIdCache -----------------------

    private static final class ExecutedIdCache {
        private final Path file;
        private final int max;
        private final LinkedHashSet<Integer> set;

        ExecutedIdCache(Path file, int max) {
            this.file = file;
            this.max = Math.max(100, max);
            this.set = new LinkedHashSet<>();
        }

        synchronized void load() {
            try {
                Files.createDirectories(file.getParent());
                if (!Files.exists(file)) return;
                try (BufferedReader r = Files.newBufferedReader(file, StandardCharsets.UTF_8)) {
                    String line;
                    while ((line = r.readLine()) != null) {
                        line = line.trim();
                        if (line.isEmpty()) continue;
                        try {
                            set.add(Integer.parseInt(line));
                        } catch (Exception ignored) {}
                    }
                }
                trimToMax();
            } catch (Exception ignored) {}
        }

        synchronized void save() {
            try {
                Files.createDirectories(file.getParent());
                try (BufferedWriter w = Files.newBufferedWriter(file, StandardCharsets.UTF_8)) {
                    for (Integer id : set) {
                        w.write(String.valueOf(id));
                        w.newLine();
                    }
                }
            } catch (Exception ignored) {}
        }

        synchronized boolean contains(int id) {
            return set.contains(id);
        }

        synchronized void add(int id) {
            set.add(id);
            trimToMax();
            // Persist occasionally for crash safety
            if (set.size() % 25 == 0) save();
        }

        synchronized int size() {
            return set.size();
        }

        private void trimToMax() {
            while (set.size() > max) {
                Iterator<Integer> it = set.iterator();
                if (it.hasNext()) {
                    it.next();
                    it.remove();
                } else {
                    break;
                }
            }
        }
    }
}
