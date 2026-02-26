package net.orbis;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import com.google.gson.JsonNull;
import com.google.gson.JsonParser;

import com.google.inject.Inject;
import com.moandjiezana.toml.Toml;

import com.velocitypowered.api.command.CommandSource;
import com.velocitypowered.api.command.SimpleCommand;
import com.velocitypowered.api.event.Subscribe;
import com.velocitypowered.api.event.player.ServerPreConnectEvent;
import com.velocitypowered.api.event.proxy.ProxyInitializeEvent;
import com.velocitypowered.api.event.proxy.ProxyShutdownEvent;
import com.velocitypowered.api.plugin.Plugin;
import com.velocitypowered.api.plugin.annotation.DataDirectory;
import com.velocitypowered.api.proxy.Player;
import com.velocitypowered.api.proxy.ProxyServer;
import com.velocitypowered.api.proxy.server.RegisteredServer;
import com.velocitypowered.api.scheduler.ScheduledTask;

import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.format.NamedTextColor;

import net.luckperms.api.LuckPerms;
import net.luckperms.api.LuckPermsProvider;
import net.luckperms.api.model.group.Group;
import net.luckperms.api.model.user.User;
import net.luckperms.api.node.types.InheritanceNode;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.time.Duration;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;
import java.util.stream.Collectors;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

@Plugin(id = "orbisproxylink", name = "OrbisProxyLink", version = "1.1.7")
public final class OrbisProxyLink {

    // Signature v2 (matches OrbisPaperAgent v1.1.0)
    private static final String HDR_TS = "X-Orbis-Ts";
    private static final String HDR_NONCE = "X-Orbis-Nonce";
    private static final String HDR_SIG = "X-Orbis-Sig";

    // Optional hint header (Velocity -> Orbis Cloud): list of configured servers.
    // Preferred over query params to avoid URL logging.
    private static final String HDR_SERVERS = "X-Orbis-Servers";
    private static final String HDR_PLAYERS = "X-Orbis-Players";
    private static final String HDR_VERSION = "X-Orbis-Version";

    private final ProxyServer proxy;
    private final Path dataDirectory;
    private final HttpClient http;

    private String botBaseUrl;
    private String sharedSecret;

    private String hubServer;
    private String survivalServer;

    // Future-proof: allow gating multiple servers.
    private Set<String> gatedServersLower = Set.of();

    // API path templates (keep defaults compatible with current Orbis Cloud endpoints)
    private String accessCheckPathTemplate;
    private String linkCreatePath;
    private String linkStatusPathTemplate;

    // Action queue (proxy-level)
    private boolean enableActionPolling;
    private String actionPollPathTemplate;
    private String actionAckPath;
    private String proxyActionName;
    private int actionPollSeconds;
    private int actionPollLimit;

    // Link polling
    private int pollSeconds;
    private int pollTimeoutSeconds;

    // Performance + safety
    private int accessCacheSeconds;
    private int accessNegativeCacheSeconds;
    private int gateMessageCooldownSeconds;
    private int apiTimeoutSeconds;

    private Duration apiTimeout;

    // Maintenance gating
    private String maintenanceBypassPermission;

    // Maintenance control (two-way)
    private String maintenanceModePath;
    private String maintenanceManagePermission;

    // Optional: grant a LuckPerms group when linking completes (proxy-level)
    private String linkGrantGroup;
    // Optional: auto-send linked players to this server when /link is used.
    private String linkAutosendServer;

    // LuckPerms hook (optional)
    private volatile LuckPerms luckPerms;

    private record AccessDecision(boolean allowed, boolean maintenance) {}

    private record IdentityEnvelope(
            String networkMode,
            String platform,
            UUID javaUuid,
            String floodgateUuid,
            String xuid,
            String username,
            String identityKey
    ) {}

    private record LinkStatusResult(boolean linked, boolean conflict) {}

    private record LinkCodeResult(String code, boolean conflict) {}

    private record CachedDecision(boolean allowed, boolean maintenance, long expiresAtMs) {}

    // UUID -> CachedDecision
    private final Map<UUID, CachedDecision> accessCache = new ConcurrentHashMap<>();

    // UUID -> last time we sent the gate message
    private final Map<UUID, Long> lastGateMsgMs = new ConcurrentHashMap<>();

    // UUID -> link poll task + in-flight guard + start time
    private record PollState(ScheduledTask task, AtomicBoolean inFlight, long startedAtMs) {}
    private final Map<UUID, PollState> pollTasks = new ConcurrentHashMap<>();

    // Action poll task + in-flight guard
    private ScheduledTask actionPollTask;
    private final AtomicBoolean actionPollInFlight = new AtomicBoolean(false);

    // Cached CSV of configured servers (Velocity -> Orbis Cloud /status auto-detection)
    private final AtomicReference<String> cachedServersCsv = new AtomicReference<>("");
    private ScheduledTask serversRefreshTask;

    @Inject
    public OrbisProxyLink(ProxyServer proxy, @DataDirectory Path dataDirectory) {
        this.proxy = proxy;
        this.dataDirectory = dataDirectory;
        this.http = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(5))
                .build();
    }

    @Subscribe
    public void onProxyInit(ProxyInitializeEvent e) {
        loadConfig();

        proxy.getCommandManager().register("link", new LinkCommand());
        proxy.getCommandManager().register("survival", new SurvivalCommand());
        proxy.getCommandManager().register("maintenance", new MaintenanceCommand());

        // Optional integrations
        hookLuckPerms();

        if (enableActionPolling) {
            // Provide Orbis Cloud with a hint about known server names.
            refreshServersCsv();
            serversRefreshTask = proxy.getScheduler()
                    .buildTask(this, this::refreshServersCsv)
                    .repeat(30, TimeUnit.SECONDS)
                    .schedule();

            startActionPolling();
        }

        proxy.getConsoleCommandSource().sendMessage(Component.text("[OrbisProxyLink] Loaded v1.1.7", NamedTextColor.GREEN));
    }

    @Subscribe
    public void onProxyShutdown(ProxyShutdownEvent event) {
        for (PollState st : pollTasks.values()) {
            try { st.task.cancel(); } catch (Exception ignored) {}
        }
        pollTasks.clear();

        if (actionPollTask != null) {
            try { actionPollTask.cancel(); } catch (Exception ignored) {}
            actionPollTask = null;
        }

        if (serversRefreshTask != null) {
            try { serversRefreshTask.cancel(); } catch (Exception ignored) {}
            serversRefreshTask = null;
        }
    }

    private void refreshServersCsv() {
        try {
            String csv = proxy.getAllServers().stream()
                    .map(RegisteredServer::getServerInfo)
                    .map(info -> info.getName())
                    .filter(n -> n != null && !n.isBlank())
                    .sorted(String.CASE_INSENSITIVE_ORDER)
                    .collect(Collectors.joining(","));

            // Defensive cap: avoid pathological headers.
            if (csv.length() > 1024) {
                csv = "";
            }
            cachedServersCsv.set(csv);
        } catch (Exception ignored) {
            cachedServersCsv.set("");
        }
    }

    private void loadConfig() {
        try {
            File dir = dataDirectory.toFile();
            if (!dir.exists()) dir.mkdirs();

            File configFile = new File(dir, "config.toml");
            if (!configFile.exists()) {
                try (InputStream in = getClass().getClassLoader().getResourceAsStream("config.toml")) {
                    if (in == null) throw new IllegalStateException("Missing embedded config.toml");
                    try (FileOutputStream out = new FileOutputStream(configFile)) {
                        in.transferTo(out);
                    }
                }
            }

            Toml toml = new Toml().read(configFile);

            botBaseUrl = forceHttpsBaseUrl(toml.getString("bot_base_url", "https://127.0.0.1:8765"));
            sharedSecret = toml.getString("shared_secret", "CHANGE_THIS_TO_MATCH_BOT");

            hubServer = toml.getString("hub_server", "lobby");
            survivalServer = toml.getString("survival_server", "survival");

            // Optional: gated_servers array.
            List<String> gated = toml.getList("gated_servers");
            Set<String> gate = new HashSet<>();
            if (gated != null && !gated.isEmpty()) {
                for (String s : gated) {
                    if (s != null && !s.isBlank()) gate.add(s.toLowerCase(Locale.ROOT));
                }
            }
            if (gate.isEmpty()) {
                gate.add(survivalServer.toLowerCase(Locale.ROOT));
            }
            gatedServersLower = Set.copyOf(gate);

            pollSeconds = Math.toIntExact(toml.getLong("poll_seconds", 3L));
            pollTimeoutSeconds = Math.toIntExact(toml.getLong("poll_timeout_seconds", 120L));

            accessCacheSeconds = Math.toIntExact(toml.getLong("access_cache_seconds", 15L));
            accessNegativeCacheSeconds = Math.toIntExact(toml.getLong("access_negative_cache_seconds", 5L));
            gateMessageCooldownSeconds = Math.toIntExact(toml.getLong("gate_message_cooldown_seconds", 3L));
            apiTimeoutSeconds = Math.toIntExact(toml.getLong("api_timeout_seconds", 5L));
            apiTimeout = Duration.ofSeconds(Math.max(2, apiTimeoutSeconds));

            accessCheckPathTemplate = toml.getString("access_check_path_template", "/access/survival/{uuid}");
            linkCreatePath = toml.getString("link_create_path", "/linkcode/create");
            linkStatusPathTemplate = toml.getString("link_status_path_template", "/linkcode/status/{uuid}");

            enableActionPolling = Boolean.TRUE.equals(toml.getBoolean("enable_action_polling", true));
            proxyActionName = toml.getString("proxy_action_name", "proxy");
            actionPollSeconds = Math.toIntExact(toml.getLong("action_poll_seconds", 2L));
            actionPollLimit = Math.toIntExact(toml.getLong("action_poll_limit", 3L));
            actionPollPathTemplate = toml.getString("action_poll_path_template", "/actions/poll/{proxy}?limit={limit}");
            actionAckPath = toml.getString("action_ack_path", "/actions/ack");

            maintenanceBypassPermission = toml.getString("maintenance_bypass_permission", "orbis.maintenance.bypass");
            maintenanceModePath = toml.getString("maintenance_mode_path", "/maintenance/mode");
            maintenanceManagePermission = toml.getString("maintenance_manage_permission", "orbis.maintenance.manage");
            linkGrantGroup = toml.getString("link_grant_group", "memberplus");
            linkAutosendServer = toml.getString("link_autosend_server", survivalServer);

            if (sharedSecret == null || sharedSecret.isBlank() || sharedSecret.contains("CHANGE_THIS")) {
                proxy.getConsoleCommandSource().sendMessage(Component.text(
                        "[OrbisProxyLink] WARNING: shared_secret is not set. Gating will fail closed.",
                        NamedTextColor.YELLOW));
            }

        } catch (Exception ex) {
            throw new RuntimeException("Failed to load config.toml", ex);
        }
    }



    private void hookLuckPerms() {
        // LuckPerms is optional unless link_grant_group is configured.
        String group = (linkGrantGroup == null ? "" : linkGrantGroup.trim());
        if (group.isEmpty()) {
            luckPerms = null;
            return;
        }
        try {
            luckPerms = LuckPermsProvider.get();
            proxy.getConsoleCommandSource().sendMessage(Component.text(
                    "[OrbisProxyLink] LuckPerms detected. Will grant group on link: " + group,
                    NamedTextColor.GRAY));
        } catch (Throwable t) {
            luckPerms = null;
            proxy.getConsoleCommandSource().sendMessage(Component.text(
                    "[OrbisProxyLink] WARNING: link_grant_group is set but LuckPerms was not found on Velocity.",
                    NamedTextColor.YELLOW));
        }
    }

    private void maybeGrantLinkGroup(UUID uuid) {
        LuckPerms lp = this.luckPerms;
        if (lp == null) return;
        String groupName = (linkGrantGroup == null ? "" : linkGrantGroup.trim());
        if (groupName.isEmpty()) return;

        // Run async to avoid blocking command or poll thread.
        CompletableFuture.runAsync(() -> {
            try {
                Group g = lp.getGroupManager().getGroup(groupName);
                if (g == null) {
                    // If group isn't loaded/known, still attempt to assign.
                }

                User user = lp.getUserManager().loadUser(uuid).get(3, TimeUnit.SECONDS);
                if (user == null) return;

                InheritanceNode node = InheritanceNode.builder(groupName).build();
                // Idempotent: if already present, add() is a no-op.
                user.data().add(node);

                lp.getUserManager().saveUser(user);
            } catch (Exception ignored) {
                // Best-effort; linking should still succeed even if LP is down.
            }
        });
    }

    private boolean tryAutosendLinkedPlayer(UUID uuid) {
        String targetName = (linkAutosendServer == null ? "" : linkAutosendServer.trim());
        if (targetName.isEmpty()) {
            return false;
        }

        Optional<Player> p = proxy.getPlayer(uuid);
        if (p.isEmpty()) {
            return false;
        }

        Optional<RegisteredServer> target = proxy.getServer(targetName);
        if (target.isEmpty()) {
            p.get().sendMessage(Component.text("⚠ Linked, but auto-send server was not found: " + targetName, NamedTextColor.YELLOW));
            return false;
        }

        p.get().createConnectionRequest(target.get()).fireAndForget();
        return true;
    }
    // =========================
    // GATE BACKEND CONNECTIONS
    // =========================

    @Subscribe
    public void onServerPreConnect(ServerPreConnectEvent event) {
        Player player = event.getPlayer();
        String targetName = event.getOriginalServer() != null
                ? event.getOriginalServer().getServerInfo().getName()
                : "";

        if (targetName.isBlank()) return;
        if (!gatedServersLower.contains(targetName.toLowerCase(Locale.ROOT))) return;

        UUID uuid = player.getUniqueId();
        long now = System.currentTimeMillis();

        CachedDecision cd = accessCache.get(uuid);
        if (cd != null && cd.expiresAtMs() > now) {
            if (cd.allowed()) return;
            if (cd.maintenance() && player.hasPermission(maintenanceBypassPermission)) return;

            routeToHubOrDeny(event);
            if (cd.maintenance()) {
                sendGateMessageThrottled(player, GateReason.MAINTENANCE);
            } else {
                sendGateMessageThrottled(player, GateReason.LINK_REQUIRED);
            }
            return;
        }

        // No cache: route to hub (or deny) and verify asynchronously.
        routeToHubOrDeny(event);
        player.sendMessage(Component.text("🔎 Verifying access...", NamedTextColor.GRAY));
        refreshAccessAsync(uuid, targetName, true);
    }

    private void routeToHubOrDeny(ServerPreConnectEvent event) {
        Optional<RegisteredServer> hub = proxy.getServer(hubServer);
        if (hub.isPresent()) {
            event.setResult(ServerPreConnectEvent.ServerResult.allowed(hub.get()));
        } else {
            event.setResult(ServerPreConnectEvent.ServerResult.denied());
        }
    }

    private enum GateReason { LINK_REQUIRED, MAINTENANCE }

    private void sendGateMessageThrottled(Player player, GateReason reason) {
        long now = System.currentTimeMillis();
        Long last = lastGateMsgMs.get(player.getUniqueId());
        if (last != null && (now - last) < (gateMessageCooldownSeconds * 1000L)) return;
        lastGateMsgMs.put(player.getUniqueId(), now);

        if (reason == GateReason.MAINTENANCE) {
            player.sendMessage(Component.text("🛠 This server is in maintenance.", NamedTextColor.YELLOW));
            player.sendMessage(Component.text("Staff only. Try again later.", NamedTextColor.GRAY));
            return;
        }

        player.sendMessage(Component.text("🔒 This server requires Discord linking.", NamedTextColor.RED));
        player.sendMessage(Component.text("Type ", NamedTextColor.GRAY)
                .append(Component.text("/link", NamedTextColor.AQUA))
                .append(Component.text(" to get your code.", NamedTextColor.GRAY)));
    }

    // =========================
    // COMMAND: /survival
    // =========================

    private final class SurvivalCommand implements SimpleCommand {
        @Override
        public void execute(Invocation invocation) {
            CommandSource src = invocation.source();
            if (!(src instanceof Player player)) {
                src.sendMessage(Component.text("Players only.", NamedTextColor.RED));
                return;
            }

            Optional<RegisteredServer> srv = proxy.getServer(survivalServer);
            if (srv.isEmpty()) {
                player.sendMessage(Component.text("Survival server not found.", NamedTextColor.RED));
                return;
            }

            UUID uuid = player.getUniqueId();
            long now = System.currentTimeMillis();

            CachedDecision cd = accessCache.get(uuid);
            if (cd != null && cd.expiresAtMs() > now) {
                if (cd.allowed() || (cd.maintenance() && player.hasPermission(maintenanceBypassPermission))) {
                    player.createConnectionRequest(srv.get()).fireAndForget();
                    return;
                }
                if (cd.maintenance()) {
                    sendGateMessageThrottled(player, GateReason.MAINTENANCE);
                    return;
                }
            }

            player.sendMessage(Component.text("🔎 Checking Survival access...", NamedTextColor.GRAY));
            refreshAccessAsync(uuid, survivalServer, true);
        }
    }


    // =========================
    // COMMAND: /maintenance
    // =========================

    private static boolean isMaintMode(String s) {
        if (s == null) return false;
        String m = s.trim().toLowerCase(Locale.ROOT);
        return m.equals("status") || m.equals("on") || m.equals("off") || m.equals("toggle")
                || m.equals("enable") || m.equals("disable") || m.equals("true") || m.equals("false");
    }

    private static String normalizeMaintMode(String s) {
        if (s == null) return "status";
        String m = s.trim().toLowerCase(Locale.ROOT);
        if (m.equals("enable") || m.equals("true")) return "on";
        if (m.equals("disable") || m.equals("false")) return "off";
        if (m.equals("status") || m.equals("on") || m.equals("off") || m.equals("toggle")) return m;
        return "status";
    }

    private static List<String> filterPrefix(List<String> options, String prefixLower) {
        if (prefixLower == null) prefixLower = "";
        String p = prefixLower.toLowerCase(Locale.ROOT);
        return options.stream()
                .filter(o -> o != null && o.toLowerCase(Locale.ROOT).startsWith(p))
                .limit(20)
                .collect(Collectors.toList());
    }

    private static List<String> concatPrefix(List<String> a, List<String> b, String prefixLower) {
        List<String> out = new java.util.ArrayList<>();
        out.addAll(filterPrefix(a, prefixLower));
        out.addAll(filterPrefix(b, prefixLower));
        // de-dupe while preserving order
        java.util.Set<String> seen = new java.util.HashSet<>();
        java.util.List<String> dedup = new java.util.ArrayList<>();
        for (String s : out) {
            if (s == null) continue;
            String k = s.toLowerCase(Locale.ROOT);
            if (seen.add(k)) dedup.add(s);
        }
        return dedup;
    }

    private final class MaintenanceCommand implements SimpleCommand {
        @Override
        public void execute(Invocation invocation) {
            CommandSource src = invocation.source();
            Player player = (src instanceof Player p) ? p : null;

            if (maintenanceManagePermission == null || maintenanceManagePermission.isBlank()) {
                src.sendMessage(Component.text("Maintenance command is not configured.", NamedTextColor.RED));
                return;
            }

            // Staff-only: require permission if invoked by a player (console is always allowed).
            if (player != null && !player.hasPermission(maintenanceManagePermission)) {
                src.sendMessage(Component.text("No permission.", NamedTextColor.RED));
                return;
            }

            String[] args = invocation.arguments();

            String server = survivalServer;
            String mode = "status";
            String reason = "";

            if (args.length == 1) {
                String a0 = args[0].trim();
                if (isMaintMode(a0)) {
                    mode = normalizeMaintMode(a0);
                } else {
                    server = a0;
                }
            } else if (args.length >= 2) {
                String a0 = args[0].trim();
                String a1 = args[1].trim();

                if (isMaintMode(a0)) {
                    mode = normalizeMaintMode(a0);
                    server = a1;
                } else if (isMaintMode(a1)) {
                    server = a0;
                    mode = normalizeMaintMode(a1);
                } else {
                    server = a0;
                    mode = normalizeMaintMode(a1);
                }

                if (args.length > 2) {
                    reason = String.join(" ", java.util.Arrays.copyOfRange(args, 2, args.length)).trim();
                }
            }

            if (server == null || server.isBlank()) server = survivalServer;
            server = server.trim().toLowerCase(Locale.ROOT);

            String displayMode = mode.toUpperCase(Locale.ROOT);
            src.sendMessage(Component.text("🛠 Maintenance " + displayMode + " → " + server, NamedTextColor.GRAY));

            UUID actor = (player != null) ? player.getUniqueId() : new UUID(0L, 0L);
            CommandSource replyTo = src;
            String finalServer = server;
            String finalMode = mode;
            String finalReason = reason;

            maintenanceModeAsync(finalServer, finalMode, actor, finalReason).whenComplete((obj, ex) -> {
                proxy.getScheduler().buildTask(OrbisProxyLink.this, () -> {
                    if (replyTo instanceof Player rp) {
                        if (proxy.getPlayer(rp.getUniqueId()).isEmpty()) return;
                    }

                    if (ex != null || obj == null) {
                        replyTo.sendMessage(Component.text("⚠ Maintenance request failed.", NamedTextColor.RED));
                        return;
                    }

                    boolean maint = jsonBool(obj, "maintenance", false);
                    String state = maint ? "ON" : "OFF";

                    if (finalMode.equals("status")) {
                        replyTo.sendMessage(Component.text("🛠 " + finalServer + " maintenance: " + state, maint ? NamedTextColor.YELLOW : NamedTextColor.GREEN));
                        return;
                    }

                    // Policy changed: clear caches so joins reflect immediately.
                    accessCache.clear();

                    replyTo.sendMessage(Component.text("✅ " + finalServer + " maintenance is now " + state, maint ? NamedTextColor.YELLOW : NamedTextColor.GREEN));
                }).schedule();
            });
        }

        @Override
        public List<String> suggest(Invocation invocation) {
            String[] args = invocation.arguments();

            List<String> modes = List.of("status", "on", "off", "toggle");
            List<String> servers = proxy.getAllServers().stream()
                    .map(RegisteredServer::getServerInfo)
                    .map(info -> info.getName())
                    .filter(n -> n != null && !n.isBlank())
                    .sorted(String.CASE_INSENSITIVE_ORDER)
                    .collect(Collectors.toList());

            if (args.length == 0) return modes;
            if (args.length == 1) {
                String p = args[0].toLowerCase(Locale.ROOT);
                return concatPrefix(modes, servers, p);
            }
            if (args.length == 2) {
                String a0 = args[0].toLowerCase(Locale.ROOT);
                String p = args[1].toLowerCase(Locale.ROOT);
                if (isMaintMode(a0)) return filterPrefix(servers, p);
                return filterPrefix(modes, p);
            }
            return List.of();
        }
    }

    // =========================
    // COMMAND: /link
    // =========================

    private final class LinkCommand implements SimpleCommand {
        @Override
        public void execute(Invocation invocation) {
            CommandSource src = invocation.source();
            if (!(src instanceof Player player)) {
                src.sendMessage(Component.text("Players only.", NamedTextColor.RED));
                return;
            }

            UUID uuid = player.getUniqueId();

            // If already allowed, just tell them.
            long now = System.currentTimeMillis();
            CachedDecision cd = accessCache.get(uuid);
            if (cd != null && cd.expiresAtMs() > now && (cd.allowed() || (cd.maintenance() && player.hasPermission(maintenanceBypassPermission)))) {
                if (!cd.allowed() && cd.maintenance() && !player.hasPermission(maintenanceBypassPermission)) {
                    sendGateMessageThrottled(player, GateReason.MAINTENANCE);
                    return;
                }
                maybeGrantLinkGroup(uuid);
                player.sendMessage(Component.text("✅ You already have access.", NamedTextColor.GREEN));
                if (!tryAutosendLinkedPlayer(uuid)) {
                    player.sendMessage(Component.text("Use ", NamedTextColor.GRAY)
                            .append(Component.text("/survival", NamedTextColor.AQUA))
                            .append(Component.text(" to join.", NamedTextColor.GRAY)));
                }
                return;
            }

            player.sendMessage(Component.text("⏳ Checking link status...", NamedTextColor.GRAY));
            IdentityEnvelope identity = resolveIdentityEnvelope(uuid, player.getUsername());
            checkLinkStatusAsync(identity).whenComplete((status, statusEx) -> {
                proxy.getScheduler().buildTask(OrbisProxyLink.this, () -> {
                    Optional<Player> p = proxy.getPlayer(uuid);
                    if (p.isEmpty()) return;

                    if (statusEx == null && status != null && status.conflict()) {
                        p.get().sendMessage(Component.text("⚠ Link identity conflict detected for your " + platformLabel(identity) + " profile.", NamedTextColor.RED));
                        p.get().sendMessage(Component.text("Please contact staff so this account can be linked manually.", NamedTextColor.YELLOW));
                        return;
                    }

                    if (statusEx == null && status != null && status.linked()) {
                        maybeGrantLinkGroup(uuid);
                        putAccessCache(uuid, true, false, accessCacheSeconds);
                        refreshAccessAsync(uuid, survivalServer, false);
                        p.get().sendMessage(Component.text("✅ You are already linked on " + platformLabel(identity) + ".", NamedTextColor.GREEN));
                        if (!tryAutosendLinkedPlayer(uuid)) {
                            p.get().sendMessage(Component.text("Use ", NamedTextColor.GRAY)
                                    .append(Component.text("/survival", NamedTextColor.AQUA))
                                    .append(Component.text(" to join.", NamedTextColor.GRAY)));
                        }
                        return;
                    }

                    String ign = p.get().getUsername();
                    p.get().sendMessage(Component.text("⏳ Requesting link code...", NamedTextColor.GRAY));
                    createLinkCodeAsync(resolveIdentityEnvelope(uuid, ign)).whenComplete((result, createEx) -> {
                        proxy.getScheduler().buildTask(OrbisProxyLink.this, () -> {
                            Optional<Player> p2 = proxy.getPlayer(uuid);
                            if (p2.isEmpty()) return;

                            if (createEx != null || result == null) {
                                p2.get().sendMessage(Component.text("⚠ Unable to reach link service. Try again later.", NamedTextColor.RED));
                                return;
                            }

                            if (result.conflict()) {
                                p2.get().sendMessage(Component.text("⚠ Link identity conflict detected for your " + platformLabel(identity) + " profile.", NamedTextColor.RED));
                                p2.get().sendMessage(Component.text("Please contact staff so this account can be linked manually.", NamedTextColor.YELLOW));
                                return;
                            }

                            String code = result.code();
                            if (code == null || code.isBlank()) {
                                p2.get().sendMessage(Component.text("⚠ Unable to create link code right now. Try again later.", NamedTextColor.RED));
                                return;
                            }

                            p2.get().sendMessage(Component.text("🔗 Link Code: ", NamedTextColor.GOLD)
                                    .append(Component.text(code, NamedTextColor.AQUA)));
                            p2.get().sendMessage(Component.text("In Discord, run: ", NamedTextColor.GRAY)
                                    .append(Component.text("/link " + code, NamedTextColor.AQUA)));
                            p2.get().sendMessage(Component.text("This " + platformLabel(identity) + " code expires quickly and can only be used once.", NamedTextColor.GRAY));
                            p2.get().sendMessage(Component.text("You will get a confirmation here once linked.", NamedTextColor.GRAY));

                            startPollingForAccess(uuid);
                        }).schedule();
                    });
                }).schedule();
            });
        }
    }

    // =========================
    // LINK POLLING
    // =========================

    private void startPollingForAccess(UUID uuid) {
        // Cancel old poll task if exists.
        PollState old = pollTasks.remove(uuid);
        if (old != null) {
            try { old.task.cancel(); } catch (Exception ignored) {}
        }

        long start = System.currentTimeMillis();
        AtomicBoolean inFlight = new AtomicBoolean(false);

        ScheduledTask task = proxy.getScheduler().buildTask(this, () -> {
            Optional<Player> p = proxy.getPlayer(uuid);
            if (p.isEmpty()) {
                PollState st = pollTasks.remove(uuid);
                if (st != null) {
                    try { st.task.cancel(); } catch (Exception ignored) {}
                }
                return;
            }

            long elapsedSec = (System.currentTimeMillis() - start) / 1000L;
            if (elapsedSec >= pollTimeoutSeconds) {
                PollState st = pollTasks.remove(uuid);
                if (st != null) {
                    try { st.task.cancel(); } catch (Exception ignored) {}
                }
                p.get().sendMessage(Component.text("⌛ Link timed out. Run /link again if needed.", NamedTextColor.YELLOW));
                return;
            }

            if (!inFlight.compareAndSet(false, true)) return;

            String username = p.map(Player::getUsername).orElse(uuid.toString());
            checkLinkStatusAsync(resolveIdentityEnvelope(uuid, username)).whenComplete((status, ex) -> {
                inFlight.set(false);

                if (ex != null) return;
                if (status == null || status.conflict() || !status.linked()) return;

                proxy.getScheduler().buildTask(OrbisProxyLink.this, () -> {
                    Optional<Player> p2 = proxy.getPlayer(uuid);
                    if (p2.isEmpty()) return;

                    PollState st = pollTasks.remove(uuid);
                    if (st != null) {
                        try { st.task.cancel(); } catch (Exception ignored) {}
                    }

                    // Grant LP group (best-effort)
                    maybeGrantLinkGroup(uuid);
                    putAccessCache(uuid, true, false, accessCacheSeconds);

                    // Refresh access decision to pick up maintenance state.
                    refreshAccessAsync(uuid, survivalServer, false);

                    // Tell the player.
                    p2.get().sendMessage(Component.text("✅ Linked!", NamedTextColor.GREEN));
                    if (!tryAutosendLinkedPlayer(uuid)) {
                        // If the server is in maintenance, the next /survival will show the reason.
                        p2.get().sendMessage(Component.text("Use ", NamedTextColor.GRAY)
                                .append(Component.text("/survival", NamedTextColor.AQUA))
                                .append(Component.text(" to join.", NamedTextColor.GRAY)));
                    }
                }).schedule();
            });

        }).repeat(pollSeconds, TimeUnit.SECONDS).schedule();

        pollTasks.put(uuid, new PollState(task, inFlight, start));
    }

    // =========================
    // ACTION QUEUE (Discord -> Bot -> Velocity)
    // =========================

    private void startActionPolling() {
        if (actionPollTask != null) {
            try { actionPollTask.cancel(); } catch (Exception ignored) {}
        }

        actionPollTask = proxy.getScheduler().buildTask(this, () -> {
            if (!actionPollInFlight.compareAndSet(false, true)) return;

            fetchActionsAsync().whenComplete((arr, ex) -> {
                actionPollInFlight.set(false);
                if (ex != null || arr == null || arr.isEmpty()) return;

                for (int i = 0; i < arr.size(); i++) {
                    JsonObject action;
                    try {
                        action = arr.get(i).getAsJsonObject();
                    } catch (Exception ignore) {
                        continue;
                    }

                    int id = jsonInt(action, "id", -1);
                    String type = jsonStr(action, "type", jsonStr(action, "action_type", ""));
                    type = type == null ? "" : type.trim().toUpperCase(Locale.ROOT);
                    JsonObject payload = action.has("payload") && action.get("payload").isJsonObject()
                            ? action.getAsJsonObject("payload")
                            : new JsonObject();

                    boolean ok;
                    String error;

                    switch (type) {
                        case "SEND", "SEND_PLAYER" -> {
                            ok = handleSend(payload);
                            error = ok ? null : "failed_to_send";
                        }
                        case "KICK", "KICK_PLAYER" -> {
                            ok = handleKick(payload);
                            error = ok ? null : "failed_to_kick";
                        }
                        case "BROADCAST" -> {
                            ok = handleBroadcast(payload);
                            error = ok ? null : "failed_to_broadcast";
                        }
                        default -> {
                            ok = false;
                            error = "unknown_action_type:" + type;
                        }
                    }

                    if (id > 0) {
                        ackActionAsync(id, ok, error);
                    }
                }
            });

        }).repeat(Math.max(2, actionPollSeconds), TimeUnit.SECONDS).schedule();
    }

    private CompletableFuture<JsonArray> fetchActionsAsync() {
        String path = renderActionPollPath();
        byte[] body = new byte[0];

        HttpRequest req;
        try {
            HttpRequest.Builder b = signedRequest("GET", path, body).GET();

            String servers = cachedServersCsv.get();
            if (servers != null && !servers.isBlank()) {
                b.header(HDR_SERVERS, servers);
            }

            // Lightweight heartbeat for /status auto-detection & display
            b.header(HDR_PLAYERS, String.valueOf(proxy.getPlayerCount()));
            try {
                String pv = proxy.getVersion() != null ? proxy.getVersion().getVersion() : "";
                if (pv != null && !pv.isBlank()) {
                    b.header(HDR_VERSION, "Velocity " + pv);
                }
            } catch (Exception ignored) { }
            req = b.build();
        } catch (Exception ex) {
            return CompletableFuture.failedFuture(ex);
        }

        return http.sendAsync(req, HttpResponse.BodyHandlers.ofString())
                .thenApply(res -> {
                    if (res.statusCode() == 204) return new JsonArray();
                    if (res.statusCode() != 200) return new JsonArray();

                    String raw = res.body() == null ? "" : res.body().trim();
                    if (raw.isEmpty()) return new JsonArray();

                    // Orbis Cloud returns: {"server":"proxy","actions":[...]}
                    // but we also tolerate: [...] and a single action object.
                    try {
                        var el = JsonParser.parseString(raw);
                        if (el.isJsonArray()) {
                            return el.getAsJsonArray();
                        }
                        if (el.isJsonObject()) {
                            JsonObject obj = el.getAsJsonObject();
                            if (obj.has("actions") && obj.get("actions").isJsonArray()) {
                                return obj.getAsJsonArray("actions");
                            }
                            JsonArray one = new JsonArray();
                            one.add(obj);
                            return one;
                        }
                    } catch (Exception ignored) {}

                    return new JsonArray();
                });
    }

    private void ackActionAsync(int id, boolean ok, String error) {
        String path = actionAckPath;
        // Bot expects: {id, ok, error?}
        // Only send error when ok=false to avoid polluting last_error.
        String json;
        if (ok) {
            json = "{\"id\":" + id + ",\"ok\":true}";
        } else {
            String e = (error == null || error.isBlank()) ? "failed" : error;
            json = "{\"id\":" + id + ",\"ok\":false,\"error\":\"" + escapeJson(e) + "\"}";
        }
        byte[] body = json.getBytes(StandardCharsets.UTF_8);

        HttpRequest req;
        try {
            req = signedRequest("POST", path, body)
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofByteArray(body))
                    .build();
        } catch (Exception ex) {
            return;
        }

        http.sendAsync(req, HttpResponse.BodyHandlers.discarding());
    }

    private boolean handleSend(JsonObject payload) {
        String playerName = jsonStr(payload, "player", "");
        String uuidStr = jsonStr(payload, "uuid", "");
        String serverName = jsonStr(payload, "server", "");
        if (serverName.isEmpty()) return false;

        Optional<Player> p = Optional.empty();
        if (!uuidStr.isBlank()) {
            try {
                p = proxy.getPlayer(UUID.fromString(uuidStr));
            } catch (Exception ignored) {}
        }
        if (p.isEmpty() && !playerName.isBlank()) {
            p = proxy.getPlayer(playerName);
        }
        if (p.isEmpty()) return false;

        Optional<RegisteredServer> srv = proxy.getServer(serverName);
        if (srv.isEmpty()) return false;

        p.get().createConnectionRequest(srv.get()).fireAndForget();
        return true;
    }

    private boolean handleKick(JsonObject payload) {
        String playerName = jsonStr(payload, "player", "");
        String uuidStr = jsonStr(payload, "uuid", "");
        String reason = jsonStr(payload, "reason", "Kicked by staff");
        Optional<Player> p = Optional.empty();
        if (!uuidStr.isBlank()) {
            try {
                p = proxy.getPlayer(UUID.fromString(uuidStr));
            } catch (Exception ignored) {}
        }
        if (p.isEmpty() && !playerName.isBlank()) {
            p = proxy.getPlayer(playerName);
        }
        if (p.isEmpty()) return false;

        p.get().disconnect(Component.text(reason, NamedTextColor.RED));
        return true;
    }

    private boolean handleBroadcast(JsonObject payload) {
        String message = jsonStr(payload, "message", "");
        if (message.isEmpty()) return false;

        Component c = Component.text(message, NamedTextColor.GOLD);
        for (Player p : proxy.getAllPlayers()) {
            p.sendMessage(c);
        }
        proxy.getConsoleCommandSource().sendMessage(Component.text("[Orbis] Broadcast: " + message, NamedTextColor.GRAY));
        return true;
    }

    // =========================
    // BOT API CALLS
    // =========================

    private CompletableFuture<AccessDecision> checkAccessAsync(UUID uuid, String serverName) {
        String path = renderPath(accessCheckPathTemplate, uuid, serverName);
        byte[] body = new byte[0];

        HttpRequest req;
        try {
            req = signedRequest("GET", path, body).GET().build();
        } catch (Exception ex) {
            return CompletableFuture.completedFuture(new AccessDecision(false, false));
        }

        return http.sendAsync(req, HttpResponse.BodyHandlers.ofString())
                .thenApply(res -> {
                    if (res.statusCode() != 200) return new AccessDecision(false, false);
                    JsonObject obj = JsonParser.parseString(res.body()).getAsJsonObject();
                    boolean allowed = jsonBool(obj, "allowed", false)
                            || jsonBool(obj, "survival_access", false)
                            || jsonBool(obj, "linked", false);
                    boolean maintenance = jsonBool(obj, "maintenance", false);
                    return new AccessDecision(allowed, maintenance);
                })
                .exceptionally(ignored -> new AccessDecision(false, false));
    }

    private CompletableFuture<LinkStatusResult> checkLinkStatusAsync(IdentityEnvelope identity) {
        String path = renderPath(linkStatusPathTemplate, identity.javaUuid(), survivalServer);
        byte[] body = new byte[0];

        HttpRequest req;
        try {
            req = signedRequest("GET", path, body, identity).GET().build();
        } catch (Exception ex) {
            return CompletableFuture.completedFuture(new LinkStatusResult(false, false));
        }

        return http.sendAsync(req, HttpResponse.BodyHandlers.ofString())
                .thenApply(res -> {
                    if (res.statusCode() == 409) return new LinkStatusResult(false, true);
                    if (res.statusCode() != 200) return new LinkStatusResult(false, false);
                    JsonObject obj = JsonParser.parseString(res.body()).getAsJsonObject();
                    boolean conflict = jsonBool(obj, "conflict", false)
                            || "conflict".equalsIgnoreCase(jsonStr(obj, "status", ""));
                    if (conflict) return new LinkStatusResult(false, true);
                    boolean linked = jsonBool(obj, "survival_access", false)
                            || jsonBool(obj, "linked", false)
                            || jsonBool(obj, "allowed", false);
                    return new LinkStatusResult(linked, false);
                })
                .exceptionally(ignored -> new LinkStatusResult(false, false));
    }

    private CompletableFuture<LinkCodeResult> createLinkCodeAsync(IdentityEnvelope identity) {
        String path = linkCreatePath;
        JsonObject bodyJson = new JsonObject();
        bodyJson.addProperty("uuid", identity.javaUuid().toString());
        bodyJson.addProperty("ign", identity.username());
        addIdentityEnvelope(bodyJson, identity);
        String json = bodyJson.toString();
        byte[] body = json.getBytes(StandardCharsets.UTF_8);

        HttpRequest req;
        try {
            req = signedRequest("POST", path, body, identity)
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofByteArray(body))
                    .build();
        } catch (Exception ex) {
            return CompletableFuture.completedFuture(new LinkCodeResult(null, false));
        }

        return http.sendAsync(req, HttpResponse.BodyHandlers.ofString())
                .thenApply(res -> {
                    if (res.statusCode() == 409) return new LinkCodeResult(null, true);
                    if (res.statusCode() != 200) return new LinkCodeResult(null, false);
                    JsonObject obj = JsonParser.parseString(res.body()).getAsJsonObject();
                    boolean conflict = jsonBool(obj, "conflict", false)
                            || "conflict".equalsIgnoreCase(jsonStr(obj, "status", ""));
                    if (conflict) return new LinkCodeResult(null, true);
                    return new LinkCodeResult(jsonStr(obj, "code", null), false);
                })
                .exceptionally(ignored -> new LinkCodeResult(null, false));
    }


    private CompletableFuture<JsonObject> maintenanceModeAsync(String server, String mode, UUID actorUuid, String reason) {
        String path = maintenanceModePath;
        if (path == null || path.isBlank()) {
            return CompletableFuture.completedFuture(null);
        }

        StringBuilder sb = new StringBuilder();
        sb.append("{\"server\":\"").append(escapeJson(server))
          .append("\",\"mode\":\"").append(escapeJson(mode))
          .append("\",\"actor_uuid\":\"").append(actorUuid).append("\"");
        if (reason != null && !reason.isBlank()) {
            sb.append(",\"reason\":\"").append(escapeJson(reason)).append("\"");
        }
        sb.append("}");
        String json = sb.toString();

        byte[] body = json.getBytes(StandardCharsets.UTF_8);

        HttpRequest req;
        try {
            req = signedRequest("POST", path, body)
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofByteArray(body))
                    .build();
        } catch (Exception ex) {
            return CompletableFuture.completedFuture(null);
        }

        return http.sendAsync(req, HttpResponse.BodyHandlers.ofString())
                .thenApply(res -> {
                    if (res.statusCode() != 200) return null;
                    String raw = res.body() == null ? "" : res.body().trim();
                    if (raw.isEmpty()) return null;
                    try {
                        var el = JsonParser.parseString(raw);
                        if (el.isJsonObject()) return el.getAsJsonObject();
                    } catch (Exception ignored) {}
                    return null;
                })
                .exceptionally(ignored -> null);
    }

    private void refreshAccessAsync(UUID uuid, String serverName, boolean connectIfAllowed) {
        checkAccessAsync(uuid, serverName).whenComplete((dec, ex) -> {
            boolean ok = ex == null && dec != null && dec.allowed();
            boolean maint = (dec != null && dec.maintenance());

            // Cache result.
            // If maintenance is on, keep cache short so toggles propagate quickly.
            int ttl = ok ? accessCacheSeconds : accessNegativeCacheSeconds;
            if (maint) ttl = Math.min(ttl, 5);
            putAccessCache(uuid, ok, maint, ttl);

            if (!connectIfAllowed) return;

            proxy.getScheduler().buildTask(this, () -> {
                Optional<Player> p = proxy.getPlayer(uuid);
                if (p.isEmpty()) return;

                if (maint && !p.get().hasPermission(maintenanceBypassPermission)) {
                    sendGateMessageThrottled(p.get(), GateReason.MAINTENANCE);
                    return;
                }

                if (!ok) {
                    sendGateMessageThrottled(p.get(), GateReason.LINK_REQUIRED);
                    return;
                }

                Optional<RegisteredServer> srv = proxy.getServer(serverName);
                if (srv.isEmpty()) return;

                p.get().createConnectionRequest(srv.get()).fireAndForget();
            }).schedule();
        });
    }

    private void putAccessCache(UUID uuid, boolean allowed, boolean maintenance, int seconds) {
        long exp = System.currentTimeMillis() + (Math.max(1, seconds) * 1000L);
        accessCache.put(uuid, new CachedDecision(allowed, maintenance, exp));
    }

    private String renderActionPollPath() {
        String p = actionPollPathTemplate;
        p = p.replace("{proxy}", escapePath(proxyActionName));
        p = p.replace("{limit}", Integer.toString(Math.max(1, actionPollLimit)));
        return p;
    }

    private static String renderPath(String template, UUID uuid, String serverName) {
        String p = template;
        p = p.replace("{uuid}", uuid.toString());
        p = p.replace("{server}", escapePath(serverName));
        p = p.replace("{survival}", "survival");
        p = p.replace("{proxy}", "proxy");
        return p;
    }

    private IdentityEnvelope resolveIdentityEnvelope(UUID javaUuid, String username) {
        String name = (username == null || username.isBlank()) ? javaUuid.toString() : username;
        return new IdentityEnvelope("online", "java", javaUuid, null, null, name, name.toLowerCase(Locale.ROOT));
    }

    private static String platformLabel(IdentityEnvelope identity) {
        return "bedrock".equalsIgnoreCase(identity.platform()) ? "Bedrock" : "Java";
    }

    private void addIdentityEnvelope(JsonObject body, IdentityEnvelope identity) {
        if (body == null || identity == null) return;
        body.addProperty("network_mode", identity.networkMode());
        body.addProperty("platform", identity.platform());
        body.addProperty("java_uuid", identity.javaUuid().toString());
        if (identity.floodgateUuid() == null) body.add("floodgate_uuid", JsonNull.INSTANCE); else body.addProperty("floodgate_uuid", identity.floodgateUuid());
        if (identity.xuid() == null) body.add("xuid", JsonNull.INSTANCE); else body.addProperty("xuid", identity.xuid());
        body.addProperty("username", identity.username());
        body.addProperty("identity_key", identity.identityKey());
    }

    private static String forceHttpsBaseUrl(String input) {
        if (input == null || input.isBlank()) return "https://127.0.0.1:8765";
        if (input.regionMatches(true, 0, "http://", 0, 7)) {
            return "https://" + input.substring(7);
        }
        return input;
    }

    private static String escapePath(String s) {
        if (s == null) return "";
        return s.replace("..", "").replace("\\", "").replace(" ", "");
    }

    // =========================
    // SIGNATURE v2
    // =========================

    private HttpRequest.Builder signedRequest(String method, String pathAndQuery, byte[] bodyBytes) throws Exception {
        return signedRequest(method, pathAndQuery, bodyBytes, null);
    }

    private HttpRequest.Builder signedRequest(String method, String pathAndQuery, byte[] bodyBytes, IdentityEnvelope identity) throws Exception {
        String m = method.toUpperCase(Locale.ROOT);
        String nonce = UUID.randomUUID().toString();
        long ts = System.currentTimeMillis() / 1000L;
        String bodyHash = sha256Hex(bodyBytes);

        // Canonical: ts.nonce.METHOD.pathAndQuery.bodyHash
        String canon = ts + "." + nonce + "." + m + "." + pathAndQuery + "." + bodyHash;
        String sig = hmacHex(canon);

        HttpRequest.Builder builder = HttpRequest.newBuilder()
                .uri(URI.create(botBaseUrl + pathAndQuery))
                .timeout(apiTimeout)
                .header("User-Agent", "OrbisProxyLink/1.1.7")
                .header(HDR_TS, String.valueOf(ts))
                .header(HDR_NONCE, nonce)
                .header(HDR_SIG, sig);

        if (identity != null) {
            builder.header("X-Orbis-Network-Mode", identity.networkMode());
            builder.header("X-Orbis-Platform", identity.platform());
            builder.header("X-Orbis-Identity-Key", identity.identityKey());
            builder.header("X-Orbis-Username", identity.username());
            builder.header("X-Orbis-Java-UUID", identity.javaUuid().toString());
        }

        return builder;
    }

    private String hmacHex(String msg) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(sharedSecret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        return bytesToHex(mac.doFinal(msg.getBytes(StandardCharsets.UTF_8)));
    }

    private static String sha256Hex(byte[] body) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        return bytesToHex(md.digest(body));
    }

    private static boolean jsonBool(JsonObject obj, String key, boolean def) {
        return obj != null && obj.has(key) && !obj.get(key).isJsonNull() ? obj.get(key).getAsBoolean() : def;
    }

    private static String jsonStr(JsonObject obj, String key, String def) {
        return obj != null && obj.has(key) && !obj.get(key).isJsonNull() ? obj.get(key).getAsString() : def;
    }

    private static int jsonInt(JsonObject obj, String key, int def) {
        return obj != null && obj.has(key) && !obj.get(key).isJsonNull() ? obj.get(key).getAsInt() : def;
    }

    private static String bytesToHex(byte[] b) {
        StringBuilder sb = new StringBuilder(b.length * 2);
        for (byte v : b) sb.append(String.format("%02x", v));
        return sb.toString();
    }

    private static String escapeJson(String s) {
        return s == null ? "" : s.replace("\\", "\\\\").replace("\"", "\\\"");
    }
}
