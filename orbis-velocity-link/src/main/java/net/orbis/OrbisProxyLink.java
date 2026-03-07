package net.orbis;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import com.google.gson.JsonNull;
import com.google.gson.JsonParser;

import com.google.inject.Inject;
import com.moandjiezana.toml.Toml;

import com.velocitypowered.api.command.CommandSource;
import com.velocitypowered.api.command.SimpleCommand;
import com.velocitypowered.api.event.EventTask;
import com.velocitypowered.api.event.ResultedEvent;
import com.velocitypowered.api.event.Subscribe;
import com.velocitypowered.api.event.command.CommandExecuteEvent;
import com.velocitypowered.api.event.connection.DisconnectEvent;
import com.velocitypowered.api.event.connection.LoginEvent;
import com.velocitypowered.api.event.connection.PostLoginEvent;
import com.velocitypowered.api.event.connection.PreLoginEvent;
import com.velocitypowered.api.event.player.PlayerChatEvent;
import com.velocitypowered.api.event.player.ServerConnectedEvent;
import com.velocitypowered.api.event.player.ServerPreConnectEvent;
import com.velocitypowered.api.event.proxy.ProxyInitializeEvent;
import com.velocitypowered.api.event.proxy.ProxyShutdownEvent;
import com.velocitypowered.api.plugin.Plugin;
import com.velocitypowered.api.plugin.annotation.DataDirectory;
import com.velocitypowered.api.proxy.Player;
import com.velocitypowered.api.proxy.ProxyServer;
import com.velocitypowered.api.proxy.ServerConnection;
import com.velocitypowered.api.proxy.server.RegisteredServer;
import com.velocitypowered.api.scheduler.ScheduledTask;

import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.event.ClickEvent;
import net.kyori.adventure.text.event.HoverEvent;
import net.kyori.adventure.text.format.NamedTextColor;
import net.kyori.adventure.text.format.TextDecoration;

import net.luckperms.api.LuckPerms;
import net.luckperms.api.LuckPermsProvider;
import net.luckperms.api.model.group.Group;
import net.luckperms.api.model.user.User;
import net.luckperms.api.node.types.InheritanceNode;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.InetAddress;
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
import java.util.Comparator;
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

@Plugin(id = "orbisproxylink", name = "OrbisProxyLink", version = "1.2.0")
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
    private String keyId;
    private String configSigningSecret;
    private String configSigningKeyId;
    private String configBundlePathTemplate;
    private String configReportAppliedPath;
    private int configRefreshSeconds;
    private volatile int activeConfigVersion = 0;
    private volatile String activeConfigHash = "";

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
    private boolean autoSendLinked;
    private String autoSendTarget;
    private int autoSendDelayMs;
    private int reconnectGraceSeconds;
    private int retryBackoffMs;
    private int maxRetries;

    private Duration apiTimeout;

    // Maintenance gating
    private String maintenanceBypassPermission;

    // Maintenance control (two-way)
    private String maintenanceModePath;
    private String maintenanceManagePermission;

    // Optional: grant a LuckPerms group when linking completes (proxy-level)
    private String linkGrantGroup;

    // Discord invite URL (shown via /discord command and /link output)
    private String discordInviteUrl;

    private String messagePrefix;
    private Map<String, String> messages = Map.of();

    // Social (Cloud-backed; lightweight proxy UX)
    private boolean enableSocial;
    private String playerSessionPath;
    private int socialCacheSeconds;

    private String identityMode;
    private String offlineIdentityStrategy;
    private boolean floodgateEnabled;

    // Phase 1: PreLoginEvent auth forking
    private String authResolvePath;
    private String bedrockPrefix;
    private int authCacheTtlSeconds;
    private int crackedCacheTtlSeconds;

    // Phase 2: Floodgate spoof detection (runtime reflection)
    private volatile boolean floodgateApiAvailable;
    private boolean bedrockRequireLink;

    // Phase 3: Discord 2FA challenge for cracked players
    private String authChallengePath;
    private String authChallengeStatusPathTemplate;
    private int challengePollSeconds;
    private int challengeTimeoutSeconds;

    // Phase 3: Inbound webhook server (receives POST /proxy/release from orbis-bot)
    private com.sun.net.httpserver.HttpServer webhookServer;
    private boolean webhookEnabled;
    private String webhookListenHost;
    private int webhookListenPort;

    // Phase 3: DM retry loop
    private int challengeDmRetryDelaySeconds;
    private int challengeDmMaxRetries;
    private final Map<UUID, Integer> challengeDmRetries = new ConcurrentHashMap<>();

    // Phase 4: Limbo command restriction
    private String limboServer;
    private Set<String> allowedLimboCommands;

    // Phase 7: Chat signature handling (1.21.4+)
    private boolean stripChatSignatures;

    private String mcLookupPathTemplate;

    private String friendsListPathTemplate;
    private String friendsRequestPath;
    private String friendsRespondPath;
    private String friendsBlockPath;

    private String partyStatePathTemplate;
    private String partyInvitesPathTemplate;
    private String partyCreatePath;
    private String partyInvitePath;
    private String partyRespondPath;
    private String partyLeavePath;

    private record CachedParty(String partyId, UUID leader, List<UUID> members, long expiresAtMs) {}
    private final Map<UUID, CachedParty> partyCache = new ConcurrentHashMap<>();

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

    private record AccountLookupRecord(
            String identityKey,
            String platform,
            String displayName,
            UUID javaUuid,
            UUID legacyUuid
    ) {
        private String choiceToken() {
            return displayName + "#" + platform;
        }
    }

    private record CachedDecision(boolean allowed, boolean maintenance, long expiresAtMs) {}
    private record PendingJoinIntent(UUID playerUuid, String targetServer, long expiresAtMs, int retries, long nextAttemptAtMs) {}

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
    private ScheduledTask serverAvailabilityTask;
    private ScheduledTask pendingIntentRetryTask;
    private final AtomicBoolean autoSendTargetAvailable = new AtomicBoolean(true);
    private final Map<UUID, PendingJoinIntent> pendingJoinIntents = new ConcurrentHashMap<>();

    // Phase 1: auth type cache (username -> cached auth decision)
    private record CachedAuthType(String authType, String premiumUuid, long expiresAtMs) {}
    private final Map<String, CachedAuthType> authTypeCache = new ConcurrentHashMap<>();
    private int authCacheMaxSize;

    // Phase 3: verified players (passed all auth) and pending challenge tracking
    private final Set<UUID> verifiedPlayers = ConcurrentHashMap.newKeySet();
    private record PendingChallenge(String challengeId, UUID playerUuid, String username, long createdAtMs) {}
    private final Map<UUID, PendingChallenge> pendingChallenges = new ConcurrentHashMap<>();
    private final Map<UUID, PollState> challengePollTasks = new ConcurrentHashMap<>();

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
        proxy.getCommandManager().register("discord", new DiscordCommand());
        proxy.getCommandManager().register("survival", new SurvivalCommand());
        proxy.getCommandManager().register("maintenance", new MaintenanceCommand());

        if (enableSocial) {
            proxy.getCommandManager().register("friend", new FriendCommand());
            proxy.getCommandManager().register("party", new PartyCommand());
            proxy.getCommandManager().register("pc", new PartyChatCommand());
        }

        // Optional integrations
        hookLuckPerms();
        hookFloodgate();

        refreshConfigBundleAsync();
        proxy.getScheduler()
                .buildTask(this, this::refreshConfigBundleAsync)
                .repeat(Math.max(5, configRefreshSeconds), TimeUnit.SECONDS)
                .schedule();

        if (enableActionPolling) {
            // Provide Orbis Cloud with a hint about known server names.
            refreshServersCsv();
            serversRefreshTask = proxy.getScheduler()
                    .buildTask(this, this::refreshServersCsv)
                    .repeat(30, TimeUnit.SECONDS)
                    .schedule();

            startActionPolling();
        }

        startServerAvailabilityWatch();

        // Auth cache maintenance — periodic eviction of expired entries and hard cap enforcement
        proxy.getScheduler().buildTask(this, this::pruneAuthTypeCache)
                .repeat(60, TimeUnit.SECONDS)
                .schedule();

        // Inbound webhook server — receives POST /proxy/release from orbis-bot
        if (webhookEnabled) {
            startWebhookServer();
        }

        proxy.getConsoleCommandSource().sendMessage(Component.text("[OrbisProxyLink] Loaded v1.2.0", NamedTextColor.GREEN));
    }

    @Subscribe
    public void onProxyShutdown(ProxyShutdownEvent event) {
        for (PollState st : pollTasks.values()) {
            try { st.task().cancel(); } catch (Exception ignored) {}
        }
        pollTasks.clear();

        for (PollState st : challengePollTasks.values()) {
            try { st.task().cancel(); } catch (Exception ignored) {}
        }
        challengePollTasks.clear();
        pendingChallenges.clear();
        verifiedPlayers.clear();

        if (actionPollTask != null) {
            try { actionPollTask.cancel(); } catch (Exception ignored) {}
            actionPollTask = null;
        }

        if (serversRefreshTask != null) {
            try { serversRefreshTask.cancel(); } catch (Exception ignored) {}
            serversRefreshTask = null;
        }

        if (serverAvailabilityTask != null) {
            try { serverAvailabilityTask.cancel(); } catch (Exception ignored) {}
            serverAvailabilityTask = null;
        }
        if (pendingIntentRetryTask != null) {
            try { pendingIntentRetryTask.cancel(); } catch (Exception ignored) {}
            pendingIntentRetryTask = null;
        }
        pendingJoinIntents.clear();

        if (webhookServer != null) {
            try { webhookServer.stop(5); } catch (Exception ignored) {}
            webhookServer = null;
        }
    }
    // =========================
    // PHASE 1: PreLoginEvent Cryptographic Forking
    // =========================

    @Subscribe
    public EventTask onPreLogin(PreLoginEvent event) {
        return EventTask.async(() -> {
            String username = event.getUsername();
            if (username == null || username.isBlank()) return;
            String usernameLower = username.toLowerCase(Locale.ROOT);

            // Check in-memory cache first
            CachedAuthType cached = authTypeCache.get(usernameLower);
            if (cached != null && cached.expiresAtMs() > System.currentTimeMillis()) {
                applyAuthType(event, cached.authType());
                return;
            }

            // Bedrock prefix check (fastest, client-side)
            if (bedrockPrefix != null && !bedrockPrefix.isEmpty() && username.startsWith(bedrockPrefix)) {
                long expiry = System.currentTimeMillis() + (authCacheTtlSeconds * 1000L);
                authTypeCache.put(usernameLower, new CachedAuthType("bedrock", null, expiry));
                event.setResult(PreLoginEvent.PreLoginComponentResult.forceOfflineMode());
                return;
            }

            // Call bot /api/auth/resolve
            try {
                JsonObject body = new JsonObject();
                body.addProperty("username", username);
                body.addProperty("bedrock_prefix", bedrockPrefix != null ? bedrockPrefix : ".");
                byte[] bodyBytes = body.toString().getBytes(StandardCharsets.UTF_8);

                HttpRequest req = signedRequest("POST", authResolvePath, bodyBytes)
                        .header("Content-Type", "application/json")
                        .POST(HttpRequest.BodyPublishers.ofByteArray(bodyBytes))
                        .timeout(apiTimeout)
                        .build();

                HttpResponse<String> resp = http.send(req, HttpResponse.BodyHandlers.ofString());

                if (resp.statusCode() != 200) {
                    // Fail closed: cannot verify → reject
                    event.setResult(PreLoginEvent.PreLoginComponentResult.denied(
                            Component.text(msg("auth_service_unavailable",
                                    "Unable to verify your account. Please try again."), NamedTextColor.RED)));
                    return;
                }

                JsonObject result = JsonParser.parseString(resp.body()).getAsJsonObject();
                String authType = jsonStr(result, "auth_type", "unknown");
                String uuid = jsonStr(result, "uuid", null);

                // Edge Case 12 – Migration alert: bot flagged that a previously-cracked
                // username now resolves as a premium account.  Log the event so staff can
                // trigger the premium name-claim migration workflow.
                boolean migrationRequired = result.has("migration_required") && result.get("migration_required").getAsBoolean();
                if (migrationRequired) {
                    proxy.getConsoleCommandSource().sendMessage(Component.text(
                            "[OrbisLink] ⚠ MIGRATION REQUIRED: username=" + username
                            + " was previously cracked but now resolves as premium (uuid=" + uuid + ")."
                            + " Prompt the player to run /premium claim in Discord.",
                            NamedTextColor.YELLOW));
                }

                // Use shorter cache TTL for cracked entries so premium name changes
                // are detected sooner (Edge Case: Premium Name Purchase After Cracked Link)
                int ttl = "cracked".equals(authType) ? crackedCacheTtlSeconds : authCacheTtlSeconds;
                long expiry = System.currentTimeMillis() + (ttl * 1000L);
                authTypeCache.put(usernameLower, new CachedAuthType(authType, uuid, expiry));
                applyAuthType(event, authType);

            } catch (Exception e) {
                // Fail closed: service unreachable → reject
                event.setResult(PreLoginEvent.PreLoginComponentResult.denied(
                        Component.text(msg("auth_service_unavailable",
                                "Authentication service unavailable. Please try again."), NamedTextColor.RED)));
            }
        });
    }

    private void applyAuthType(PreLoginEvent event, String authType) {
        switch (authType) {
            case "premium" -> event.setResult(PreLoginEvent.PreLoginComponentResult.forceOnlineMode());
            case "cracked" -> event.setResult(PreLoginEvent.PreLoginComponentResult.forceOfflineMode());
            case "bedrock" -> event.setResult(PreLoginEvent.PreLoginComponentResult.forceOfflineMode());
            default -> event.setResult(PreLoginEvent.PreLoginComponentResult.denied(
                    Component.text(msg("auth_unknown_reject",
                            "Unable to verify your account. Please try again later."), NamedTextColor.RED)));
        }
    }

    // =========================
    // PHASE 2: Floodgate/Bedrock Spoof Detection
    // =========================

    @Subscribe
    public void onLogin(LoginEvent event) {
        if (!floodgateEnabled) return;
        if (bedrockPrefix == null || bedrockPrefix.isEmpty()) return;

        Player player = event.getPlayer();
        String username = player.getUsername();

        if (!username.startsWith(bedrockPrefix)) return;

        // Player has Bedrock prefix — verify via Floodgate
        if (floodgateApiAvailable) {
            if (!isFloodgatePlayer(player.getUniqueId())) {
                event.setResult(ResultedEvent.ComponentResult.denied(
                        Component.text(msg("bedrock_spoof_kick",
                                "Bedrock name prefix detected but you are not a Bedrock player."), NamedTextColor.RED)));
            }
        } else {
            // Floodgate not available — cannot verify Bedrock identity, reject Bedrock-prefix users
            event.setResult(ResultedEvent.ComponentResult.denied(
                    Component.text(msg("bedrock_no_floodgate",
                            "Bedrock login is not available at this time."), NamedTextColor.RED)));
        }
    }

    private boolean isFloodgatePlayer(UUID uuid) {
        try {
            Class<?> clazz = Class.forName("org.geysermc.floodgate.api.FloodgateApi");
            Object instance = clazz.getMethod("getInstance").invoke(null);
            return (boolean) clazz.getMethod("isFloodgatePlayer", UUID.class).invoke(instance, uuid);
        } catch (Exception e) {
            return false;
        }
    }

    // =========================
    // PHASE 4: Limbo Command Restriction
    // =========================

    @Subscribe
    public void onCommandExecute(CommandExecuteEvent event) {
        if (!(event.getCommandSource() instanceof Player player)) return;
        if (limboServer == null || limboServer.isBlank()) return;

        Optional<ServerConnection> server = player.getCurrentServer();
        if (server.isEmpty()) return;
        String serverName = server.get().getServerInfo().getName();
        if (!serverName.equalsIgnoreCase(limboServer)) return;

        // Player is on limbo — check if verified
        if (verifiedPlayers.contains(player.getUniqueId())) return;

        // Extract the base command (Velocity strips leading / but handle defensively)
        String rawCmd = event.getCommand();
        if (rawCmd.startsWith("/")) rawCmd = rawCmd.substring(1);
        String baseCmd = rawCmd.split("\\s+")[0].toLowerCase(Locale.ROOT);

        if (allowedLimboCommands != null && allowedLimboCommands.contains(baseCmd)) return;

        // Block the command
        event.setResult(CommandExecuteEvent.CommandResult.denied());
        player.sendMessage(Component.text(msg("limbo_cmd_blocked",
                "🔒 You must link your account first. Use /link"), NamedTextColor.RED));
    }

    @Subscribe
    public void onPlayerChat(PlayerChatEvent event) {
        Player player = event.getPlayer();

        // Phase 7: Strip/normalize Mojang chat signatures for cracked players (1.21.4+).
        // Cracked players do not have Mojang-signed chat profiles. Setting the ChatResult
        // to the same message text causes Velocity to forward it without the original
        // Mojang signature chain, which prevents backend kicks on unsigned packets.
        // NOTE: enforce-secure-profile=false must be set in paper-global.yml on all
        // backend Paper servers for cracked player chat to be accepted without signatures.
        if (stripChatSignatures) {
            CachedAuthType authType = authTypeCache.get(player.getUsername().toLowerCase(Locale.ROOT));
            if (authType != null && "cracked".equals(authType.authType())) {
                // Replacing the message with its own text clears the Mojang signature chain.
                event.setResult(PlayerChatEvent.ChatResult.message(event.getMessage()));
                proxy.getConsoleCommandSource().sendMessage(Component.text(
                    msg("chat_signature_warning",
                        "[OrbisProxyLink] WARN: Cracked player " + player.getUsername()
                        + " sent signed chat — stripped signature. Ensure enforce-secure-profile=false"
                        + " in paper-global.yml on all backends.",
                        Map.of("player", player.getUsername())),
                    NamedTextColor.YELLOW));
            }
        }

        if (limboServer == null || limboServer.isBlank()) return;

        Optional<ServerConnection> server = player.getCurrentServer();
        if (server.isEmpty()) return;
        String serverName = server.get().getServerInfo().getName();
        if (!serverName.equalsIgnoreCase(limboServer)) return;

        if (verifiedPlayers.contains(player.getUniqueId())) return;

        // Block chat
        event.setResult(PlayerChatEvent.ChatResult.denied());
        player.sendMessage(Component.text(msg("limbo_chat_blocked",
                "🔒 You must link your account first. Use /link"), NamedTextColor.RED));
    }

    // =========================
    // SOCIAL: presence hooks
    // =========================
    @Subscribe
    public void onServerConnected(ServerConnectedEvent event) {
        String connectedServer = "";
        try {
            connectedServer = event.getServer().getServerInfo().getName();
        } catch (Exception ignored) { }
        if (connectedServer != null && !connectedServer.isBlank()) {
            PendingJoinIntent pending = pendingJoinIntents.get(event.getPlayer().getUniqueId());
            if (pending != null && connectedServer.equalsIgnoreCase(pending.targetServer())) {
                pendingJoinIntents.remove(event.getPlayer().getUniqueId());
            }
        }

        if (!enableSocial) return;
        Player p = event.getPlayer();
        String server = connectedServer;
        try {
            if (server == null || server.isBlank()) {
                server = event.getServer().getServerInfo().getName();
            }
        } catch (Exception ignored) { }
        if (server == null || server.isBlank()) return;

        final String ign = p.getUsername();
        final UUID uuid = p.getUniqueId();
        final String s = server;

        // Fire-and-forget; never block the event thread
        proxy.getScheduler().buildTask(this, () ->
                sendPlayerSessionAsync(resolveIdentityEnvelope(uuid, ign, "online"), s, "online")
        ).schedule();
    }

    @Subscribe
    public void onDisconnect(DisconnectEvent event) {
        Player p = event.getPlayer();
        UUID uuid = p.getUniqueId();

        // Clean up Phase 1/3 state
        verifiedPlayers.remove(uuid);
        pendingChallenges.remove(uuid);
        challengeDmRetries.remove(uuid);
        PollState challengePoll = challengePollTasks.remove(uuid);
        if (challengePoll != null) {
            try { challengePoll.task().cancel(); } catch (Exception ignored) {}
        }

        if (!enableSocial) return;
        final String ign = p.getUsername();

        proxy.getScheduler().buildTask(this, () ->
                sendPlayerSessionAsync(resolveIdentityEnvelope(uuid, ign, "offline"), "", "offline")
        ).schedule();
    }

    @Subscribe
    public void onPostLogin(PostLoginEvent event) {
        Player player = event.getPlayer();
        UUID uuid = player.getUniqueId();
        String username = player.getUsername();

        // Phase 1/3: determine auth type and handle accordingly
        CachedAuthType authType = authTypeCache.get(username.toLowerCase(Locale.ROOT));
        String type = (authType != null) ? authType.authType() : "unknown";

        if ("premium".equals(type)) {
            // Premium players are automatically verified
            verifiedPlayers.add(uuid);
        } else if ("bedrock".equals(type)) {
            if (bedrockRequireLink) {
                // Bedrock players must be linked if configured; otherwise send to limbo
                proxy.getScheduler().buildTask(this, () -> {
                    if (proxy.getPlayer(uuid).isEmpty()) return;
                    startCrackedAuthFlow(uuid, username);
                }).delay(500, TimeUnit.MILLISECONDS).schedule();
                return; // Skip auto-send; handled by challenge flow
            }
            verifiedPlayers.add(uuid);
        } else if ("cracked".equals(type)) {
            // Cracked player — check if linked, then start 2FA challenge
            proxy.getScheduler().buildTask(this, () -> {
                if (proxy.getPlayer(uuid).isEmpty()) return;
                startCrackedAuthFlow(uuid, username);
            }).delay(500, TimeUnit.MILLISECONDS).schedule();
            return; // Skip auto-send; handled by challenge flow
        }

        if (!autoSendLinked) return;

        // Delay auto-send to let the initial server connection fully establish
        proxy.getScheduler().buildTask(this, () -> {
            if (proxy.getPlayer(uuid).isEmpty()) return;

            long now = System.currentTimeMillis();
            CachedDecision cached = accessCache.get(uuid);
            if (cached != null && cached.expiresAtMs() > now && cached.allowed()) {
                queuePendingJoinIntent(uuid, autoSendTarget, 0, now);
                retryPendingJoinIntents();
                return;
            }

            checkLinkStatusAsync(resolveIdentityEnvelope(uuid, player.getUsername())).whenComplete((linked, ex) -> {
                if (ex != null || !Boolean.TRUE.equals(linked)) return;

                checkAccessAsync(resolveIdentityEnvelope(uuid, player.getUsername()), autoSendTarget).whenComplete((decision, accessEx) -> {
                    if (accessEx != null || decision == null) return;

                    int ttl = decision.allowed() ? accessCacheSeconds : accessNegativeCacheSeconds;
                    if (decision.maintenance()) ttl = Math.min(ttl, 5);
                    putAccessCache(uuid, decision.allowed(), decision.maintenance(), ttl);

                    if (!decision.allowed() || decision.maintenance()) return;

                    proxy.getScheduler().buildTask(OrbisProxyLink.this, () -> {
                        if (proxy.getPlayer(uuid).isEmpty()) return;
                        queuePendingJoinIntent(uuid, autoSendTarget, 0, System.currentTimeMillis());
                        retryPendingJoinIntents();
                    }).schedule();
                });
            });
        }).delay(autoSendDelayMs, TimeUnit.MILLISECONDS).schedule();
    }

    // =========================
    // PHASE 3: Cracked Player Auth Challenge Flow
    // =========================

    private void startCrackedAuthFlow(UUID uuid, String username) {
        // First check if the player is linked
        checkLinkStatusAsync(resolveIdentityEnvelope(uuid, username)).whenComplete((linked, ex) -> {
            proxy.getScheduler().buildTask(this, () -> {
                if (proxy.getPlayer(uuid).isEmpty()) return;

                if (ex != null || !Boolean.TRUE.equals(linked)) {
                    // Not linked — player stays on limbo/hub, can use /link
                    return;
                }

                // Linked cracked player — initiate 2FA challenge
                initiateChallengeAsync(uuid, username);
            }).schedule();
        });
    }

    private void initiateChallengeAsync(UUID uuid, String username) {
        Optional<Player> playerOpt = proxy.getPlayer(uuid);
        if (playerOpt.isEmpty()) return;
        Player player = playerOpt.get();

        // Mutex: only allow one pending challenge per username.
        // If another player with the same cracked username already has a pending challenge, reject.
        String usernameLower = username.toLowerCase(Locale.ROOT);
        for (PendingChallenge existing : pendingChallenges.values()) {
            if (existing.username().toLowerCase(Locale.ROOT).equals(usernameLower) && !existing.playerUuid().equals(uuid)) {
                player.disconnect(Component.text(msg("auth_challenge_conflict",
                        "⚠ Another login is already pending verification for this username."), NamedTextColor.RED));
                return;
            }
        }

        String challengeId = UUID.randomUUID().toString();
        String ipAddress = "";
        try {
            var addr = player.getRemoteAddress();
            if (addr != null) {
                ipAddress = addr.getAddress().getHostAddress();
            }
        } catch (Exception ignored) {}

        player.sendMessage(Component.text(msg("auth_challenge_pending",
                "🔐 Verifying your identity via Discord..."), NamedTextColor.GOLD));

        JsonObject body = new JsonObject();
        body.addProperty("username", username);
        body.addProperty("ip_address", ipAddress);
        body.addProperty("challenge_id", challengeId);
        String json = body.toString();

        final String finalChallengeId = challengeId;

        postJsonAsync(authChallengePath, json, resolveIdentityEnvelope(uuid, username)).whenComplete((result, ex) -> {
            proxy.getScheduler().buildTask(this, () -> {
                if (proxy.getPlayer(uuid).isEmpty()) return;
                Player p = proxy.getPlayer(uuid).get();

                if (ex != null || result == null) {
                    p.sendMessage(Component.text(msg("auth_challenge_failed",
                            "⚠ Authentication service unavailable. Please try again later."), NamedTextColor.RED));
                    return;
                }

                String status = jsonStr(result, "status", "");

                if ("auto_approved".equals(status)) {
                    // IP session cached — player is verified
                    verifiedPlayers.add(uuid);
                    p.sendMessage(Component.text(msg("auth_auto_approved",
                            "✅ Identity verified (session cached)."), NamedTextColor.GREEN));
                    // Auto-send to survival if enabled
                    if (autoSendLinked) {
                        refreshAccessAsync(uuid, autoSendTarget, true);
                    }
                    return;
                }

                if ("challenge_sent".equals(status)) {
                    // Challenge sent — hold in limbo, poll for status
                    pendingChallenges.put(uuid, new PendingChallenge(finalChallengeId, uuid, username, System.currentTimeMillis()));
                    p.sendMessage(Component.text(msg("auth_challenge_sent",
                            "🔐 A login approval request has been sent to your Discord. Please approve or deny it."), NamedTextColor.GOLD));
                    startChallengePolling(uuid, finalChallengeId);
                    return;
                }

                if ("not_linked".equals(status)) {
                    // Not actually linked — let them use /link
                    return;
                }

                // dm_failed or other — log to console and start retry loop
                String dmError = jsonStr(result, "dm_error", "unknown");
                proxy.getConsoleCommandSource().sendMessage(Component.text(
                        "[OrbisProxyLink] DM failed for " + username + " (discord_id lookup error): " + dmError,
                        NamedTextColor.YELLOW));

                int retryCount = challengeDmRetries.getOrDefault(uuid, 0);
                if (retryCount < challengeDmMaxRetries) {
                    challengeDmRetries.put(uuid, retryCount + 1);
                    int attempt = retryCount + 1;
                    p.sendMessage(Component.text(msg("auth_dm_retry",
                            "⚠ Could not reach Discord. Retrying in {delay}s... ({attempt}/{max})",
                            Map.of("delay", String.valueOf(challengeDmRetryDelaySeconds),
                                   "attempt", String.valueOf(attempt),
                                   "max", String.valueOf(challengeDmMaxRetries))),
                            NamedTextColor.YELLOW));
                    proxy.getScheduler().buildTask(OrbisProxyLink.this, () -> {
                        if (proxy.getPlayer(uuid).isPresent()) {
                            initiateChallengeAsync(uuid, username);
                        } else {
                            challengeDmRetries.remove(uuid);
                        }
                    }).delay(challengeDmRetryDelaySeconds, TimeUnit.SECONDS).schedule();
                } else {
                    challengeDmRetries.remove(uuid);
                    p.sendMessage(Component.text(msg("auth_dm_failed_final",
                            "⚠ Could not send Discord DM after multiple attempts. Please ensure your DMs are open and reconnect."),
                            NamedTextColor.RED));
                }

            }).schedule();
        });
    }

    private void startChallengePolling(UUID uuid, String challengeId) {
        // Cancel old challenge poll if exists
        PollState old = challengePollTasks.remove(uuid);
        if (old != null) {
            try { old.task().cancel(); } catch (Exception ignored) {}
        }

        long start = System.currentTimeMillis();
        AtomicBoolean inFlight = new AtomicBoolean(false);

        ScheduledTask task = proxy.getScheduler().buildTask(this, () -> {
            Optional<Player> p = proxy.getPlayer(uuid);
            if (p.isEmpty()) {
                PollState st = challengePollTasks.remove(uuid);
                if (st != null) { try { st.task().cancel(); } catch (Exception ignored) {} }
                pendingChallenges.remove(uuid);
                return;
            }

            long elapsedSec = (System.currentTimeMillis() - start) / 1000L;
            if (elapsedSec >= challengeTimeoutSeconds) {
                PollState st = challengePollTasks.remove(uuid);
                if (st != null) { try { st.task().cancel(); } catch (Exception ignored) {} }
                pendingChallenges.remove(uuid);
                p.get().disconnect(Component.text(msg("auth_challenge_timeout",
                        "⌛ Login approval timed out. Please try again."), NamedTextColor.RED));
                return;
            }

            if (!inFlight.compareAndSet(false, true)) return;

            checkChallengeStatusAsync(challengeId).whenComplete((status, ex) -> {
                inFlight.set(false);
                if (ex != null || status == null) return;

                proxy.getScheduler().buildTask(OrbisProxyLink.this, () -> {
                    Optional<Player> p2 = proxy.getPlayer(uuid);
                    if (p2.isEmpty()) {
                        PollState st = challengePollTasks.remove(uuid);
                        if (st != null) { try { st.task().cancel(); } catch (Exception ignored) {} }
                        pendingChallenges.remove(uuid);
                        return;
                    }

                    if ("approved".equals(status)) {
                        PollState st = challengePollTasks.remove(uuid);
                        if (st != null) { try { st.task().cancel(); } catch (Exception ignored) {} }
                        pendingChallenges.remove(uuid);
                        verifiedPlayers.add(uuid);
                        p2.get().sendMessage(Component.text(msg("auth_approved",
                                "✅ Login approved!"), NamedTextColor.GREEN));
                        if (autoSendLinked) {
                            refreshAccessAsync(uuid, autoSendTarget, true);
                        }
                    } else if ("denied".equals(status)) {
                        PollState st = challengePollTasks.remove(uuid);
                        if (st != null) { try { st.task().cancel(); } catch (Exception ignored) {} }
                        pendingChallenges.remove(uuid);
                        p2.get().disconnect(Component.text(msg("auth_denied",
                                "❌ Login denied by account owner."), NamedTextColor.RED));
                    }
                    // "pending" — continue polling
                }).schedule();
            });
        }).repeat(Math.max(1, challengePollSeconds), TimeUnit.SECONDS).schedule();

        challengePollTasks.put(uuid, new PollState(task, inFlight, start));
    }

    private CompletableFuture<String> checkChallengeStatusAsync(String challengeId) {
        if (authChallengeStatusPathTemplate == null || authChallengeStatusPathTemplate.isBlank()) {
            return CompletableFuture.completedFuture(null);
        }
        String path = authChallengeStatusPathTemplate.replace("{challenge_id}", escapePath(challengeId));
        return getJsonAsync(path, null).thenApply(obj -> {
            if (obj == null) return null;
            return jsonStr(obj, "status", null);
        });
    }



    private void pruneAuthTypeCache() {
        long now = System.currentTimeMillis();
        // Remove expired entries
        authTypeCache.entrySet().removeIf(e -> e.getValue().expiresAtMs() <= now);
        // Hard cap eviction — remove oldest entries when size exceeds limit
        if (authTypeCache.size() > authCacheMaxSize) {
            authTypeCache.entrySet().stream()
                    .sorted(Comparator.comparingLong(e -> e.getValue().expiresAtMs()))
                    .limit(authTypeCache.size() - authCacheMaxSize)
                    .map(Map.Entry::getKey)
                    .toList()
                    .forEach(authTypeCache::remove);
        }
    }

    // =========================
    // INBOUND WEBHOOK SERVER (POST /proxy/release)
    // =========================

    private void startWebhookServer() {
        try {
            java.net.InetSocketAddress addr = new java.net.InetSocketAddress(webhookListenHost, webhookListenPort);
            webhookServer = com.sun.net.httpserver.HttpServer.create(addr, 0);
            webhookServer.createContext("/proxy/release", this::handleWebhookRelease);
            webhookServer.createContext("/proxy/revoke", this::handleWebhookRevoke);
            webhookServer.setExecutor(java.util.concurrent.Executors.newFixedThreadPool(2));
            webhookServer.start();
            proxy.getConsoleCommandSource().sendMessage(Component.text(
                    "[OrbisProxyLink] Webhook server listening on " + webhookListenHost + ":" + webhookListenPort
                            + " — orbis-bot PROXY_WEBHOOK_URL should point here.",
                    NamedTextColor.GREEN));
        } catch (Exception e) {
            proxy.getConsoleCommandSource().sendMessage(Component.text(
                    "[OrbisProxyLink] WARNING: Failed to start webhook server on port " + webhookListenPort + ": " + e.getMessage(),
                    NamedTextColor.RED));
        }
    }

    private void handleWebhookRelease(com.sun.net.httpserver.HttpExchange exchange) {
        try {
            // Only accept POST
            if (!"POST".equalsIgnoreCase(exchange.getRequestMethod())) {
                sendWebhookResponse(exchange, 405, "{\"ok\":false,\"error\":\"method_not_allowed\"}");
                return;
            }

            // Read request body
            byte[] bodyBytes = exchange.getRequestBody().readAllBytes();

            // Verify HMAC-v2 signature
            String ts = exchange.getRequestHeaders().getFirst("X-Orbis-Ts");
            String nonce = exchange.getRequestHeaders().getFirst("X-Orbis-Nonce");
            String sig = exchange.getRequestHeaders().getFirst("X-Orbis-Sig");
            if (ts == null || nonce == null || sig == null) {
                sendWebhookResponse(exchange, 401, "{\"ok\":false,\"error\":\"missing_signature_headers\"}");
                return;
            }
            String bodyHash = sha256Hex(bodyBytes);
            String canon = ts + "." + nonce + ".POST./proxy/release." + bodyHash;
            String expected = hmacHex(canon);
            if (!expected.equals(sig)) {
                sendWebhookResponse(exchange, 401, "{\"ok\":false,\"error\":\"invalid_signature\"}");
                return;
            }

            // Parse JSON body
            JsonObject body = JsonParser.parseString(new String(bodyBytes, StandardCharsets.UTF_8)).getAsJsonObject();
            String username = jsonStr(body, "username", "");
            String challengeId = jsonStr(body, "challenge_id", "");
            String action = jsonStr(body, "action", "");

            if (username.isBlank() || challengeId.isBlank() || action.isBlank()) {
                sendWebhookResponse(exchange, 400, "{\"ok\":false,\"error\":\"missing_fields\"}");
                return;
            }

            // Find the pending challenge by username
            UUID targetUuid = null;
            PendingChallenge pc = null;
            for (Map.Entry<UUID, PendingChallenge> entry : pendingChallenges.entrySet()) {
                if (entry.getValue().username().equalsIgnoreCase(username)) {
                    targetUuid = entry.getKey();
                    pc = entry.getValue();
                    break;
                }
            }

            if (pc == null || targetUuid == null) {
                sendWebhookResponse(exchange, 409, "{\"ok\":false,\"error\":\"no_pending_challenge\"}");
                return;
            }

            if (!pc.challengeId().equals(challengeId)) {
                sendWebhookResponse(exchange, 409, "{\"ok\":false,\"error\":\"stale_challenge_id\"}");
                return;
            }

            // Cancel the polling task for this UUID
            PollState pollState = challengePollTasks.remove(targetUuid);
            if (pollState != null) {
                try { pollState.task().cancel(); } catch (Exception ignored) {}
            }
            pendingChallenges.remove(targetUuid);

            final UUID finalUuid = targetUuid;
            final String finalAction = action;
            final String finalUsername = username;

            proxy.getConsoleCommandSource().sendMessage(Component.text(
                    "[OrbisProxyLink] Webhook: action=" + finalAction + " for username=" + finalUsername + " (challenge matched)",
                    NamedTextColor.GRAY));

            // Schedule on Velocity scheduler — must not call Velocity API from Netty handler thread
            proxy.getScheduler().buildTask(this, () -> {
                Optional<Player> playerOpt = proxy.getPlayer(finalUuid);
                if (playerOpt.isEmpty()) return;
                Player p = playerOpt.get();

                if ("approve".equals(finalAction)) {
                    verifiedPlayers.add(finalUuid);
                    p.sendMessage(Component.text(msg("auth_approved", "✅ Login approved!"), NamedTextColor.GREEN));
                    if (autoSendLinked) {
                        refreshAccessAsync(finalUuid, autoSendTarget, true);
                    }
                } else if ("deny".equals(finalAction)) {
                    p.disconnect(Component.text(msg("auth_denied", "❌ Login denied by account owner."), NamedTextColor.RED));
                }
            }).schedule();

            sendWebhookResponse(exchange, 200, "{\"ok\":true}");
        } catch (Exception e) {
            try {
                sendWebhookResponse(exchange, 500, "{\"ok\":false,\"error\":\"internal_error\"}");
            } catch (Exception ignored) {}
        }
    }

    private void handleWebhookRevoke(com.sun.net.httpserver.HttpExchange exchange) {
        try {
            if (!"POST".equalsIgnoreCase(exchange.getRequestMethod())) {
                sendWebhookResponse(exchange, 405, "{\"ok\":false,\"error\":\"method_not_allowed\"}");
                return;
            }

            byte[] bodyBytes = exchange.getRequestBody().readAllBytes();

            // Verify HMAC-v2 signature
            String ts = exchange.getRequestHeaders().getFirst("X-Orbis-Ts");
            String nonce = exchange.getRequestHeaders().getFirst("X-Orbis-Nonce");
            String sig = exchange.getRequestHeaders().getFirst("X-Orbis-Sig");
            if (ts == null || nonce == null || sig == null) {
                sendWebhookResponse(exchange, 401, "{\"ok\":false,\"error\":\"missing_signature_headers\"}");
                return;
            }
            String bodyHash = sha256Hex(bodyBytes);
            String canon = ts + "." + nonce + ".POST./proxy/revoke." + bodyHash;
            String expected = hmacHex(canon);
            if (!expected.equals(sig)) {
                sendWebhookResponse(exchange, 401, "{\"ok\":false,\"error\":\"invalid_signature\"}");
                return;
            }

            JsonObject body = JsonParser.parseString(new String(bodyBytes, StandardCharsets.UTF_8)).getAsJsonObject();
            String username = jsonStr(body, "username", "");
            String action = jsonStr(body, "action", "");

            if (username.isBlank() || !"revoke".equals(action)) {
                sendWebhookResponse(exchange, 400, "{\"ok\":false,\"error\":\"missing_fields\"}");
                return;
            }

            proxy.getConsoleCommandSource().sendMessage(Component.text(
                    "[OrbisProxyLink] Webhook revoke: username=" + username,
                    NamedTextColor.YELLOW));

            // Find online player by username and revoke their session
            proxy.getScheduler().buildTask(this, () -> {
                Optional<Player> playerOpt = proxy.getPlayer(username);
                if (playerOpt.isEmpty()) return;
                Player p = playerOpt.get();
                UUID uuid = p.getUniqueId();

                // Remove from verified set
                verifiedPlayers.remove(uuid);
                // Cancel any pending challenge
                pendingChallenges.remove(uuid);
                PollState pollState = challengePollTasks.remove(uuid);
                if (pollState != null) {
                    try { pollState.task().cancel(); } catch (Exception ignored) {}
                }
                // Clear auth type cache for this player
                authTypeCache.remove(username.toLowerCase(Locale.ROOT));

                // Send to limbo if configured, otherwise kick
                if (limboServer != null && !limboServer.isBlank()) {
                    Optional<RegisteredServer> limbo = proxy.getServer(limboServer);
                    if (limbo.isPresent()) {
                        p.sendMessage(Component.text(
                                msg("auth_revoked", "⚠ Your account has been unlinked. Please re-link to continue."),
                                NamedTextColor.RED));
                        p.createConnectionRequest(limbo.get()).fireAndForget();
                        return;
                    }
                }
                p.disconnect(Component.text(
                        msg("auth_revoked", "⚠ Your account has been unlinked. Please re-link to continue."),
                        NamedTextColor.RED));
            }).schedule();

            sendWebhookResponse(exchange, 200, "{\"ok\":true}");
        } catch (Exception e) {
            try {
                sendWebhookResponse(exchange, 500, "{\"ok\":false,\"error\":\"internal_error\"}");
            } catch (Exception ignored) {}
        }
    }

    private void sendWebhookResponse(com.sun.net.httpserver.HttpExchange exchange, int status, String body) throws Exception {
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", "application/json");
        exchange.sendResponseHeaders(status, bytes.length);
        exchange.getResponseBody().write(bytes);
        exchange.getResponseBody().close();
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

            keyId = toml.getString("key_id", "proxy");
            if (keyId == null || keyId.isBlank()) keyId = "proxy";

            configSigningKeyId = toml.getString("config_signing_key_id", "config-v1");
            configSigningSecret = toml.getString("config_signing_secret", sharedSecret);
            configBundlePathTemplate = toml.getString("config_bundle_path_template", "/config/bundle/velocity/{server}");
            configReportAppliedPath = toml.getString("config_report_applied_path", "/config/report-applied");
            configRefreshSeconds = Math.toIntExact(toml.getLong("config_refresh_seconds", 60L));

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
            autoSendLinked = Boolean.TRUE.equals(toml.getBoolean("auto_send_linked", true));
            autoSendTarget = toml.getString("auto_send_target", survivalServer);
            autoSendDelayMs = (int) Math.max(0, Math.min(10000, toml.getLong("auto_send_delay_ms", 1500L)));
            reconnectGraceSeconds = Math.toIntExact(toml.getLong("reconnect_grace_seconds", 90L));
            retryBackoffMs = Math.toIntExact(toml.getLong("retry_backoff_ms", 1500L));
            maxRetries = Math.toIntExact(toml.getLong("max_retries", 8L));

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
            discordInviteUrl = toml.getString("discord_invite_url", "");

            // Social (optional)
            enableSocial = Boolean.TRUE.equals(toml.getBoolean("enable_social", true));
            playerSessionPath = toml.getString("player_session_path", "/player/session");

            identityMode = normalizeIdentityMode(toml.getString("identity_mode", "canonical"));
            offlineIdentityStrategy = normalizeOfflineIdentityStrategy(toml.getString("offline_identity_strategy", "name_lower"));
            floodgateEnabled = Boolean.TRUE.equals(toml.getBoolean("floodgate_enabled", true));

            // Phase 1: PreLogin auth forking
            authResolvePath = toml.getString("auth_resolve_path", "/api/auth/resolve");
            bedrockPrefix = toml.getString("bedrock_prefix", ".");
            bedrockRequireLink = Boolean.TRUE.equals(toml.getBoolean("bedrock_require_link", false));
            authCacheTtlSeconds = Math.toIntExact(toml.getLong("auth_cache_ttl_seconds", 600L));
            crackedCacheTtlSeconds = Math.toIntExact(toml.getLong("cracked_cache_ttl_seconds", 60L));
            authCacheMaxSize = Math.toIntExact(toml.getLong("auth_cache_max_size", 10000L));

            // Phase 3: 2FA challenge
            authChallengePath = toml.getString("auth_challenge_path", "/api/auth/challenge");
            authChallengeStatusPathTemplate = toml.getString("auth_challenge_status_path_template", "/api/auth/challenge/status/{challenge_id}");
            challengePollSeconds = Math.toIntExact(toml.getLong("challenge_poll_seconds", 3L));
            challengeTimeoutSeconds = Math.toIntExact(toml.getLong("challenge_timeout_seconds", 300L));

            // Phase 3: Inbound webhook server
            webhookEnabled = Boolean.TRUE.equals(toml.getBoolean("webhook_enabled", false));
            webhookListenHost = toml.getString("webhook_listen_host", "0.0.0.0");
            webhookListenPort = Math.toIntExact(toml.getLong("webhook_listen_port", 25575L));

            // Phase 3: DM retry
            challengeDmRetryDelaySeconds = Math.toIntExact(toml.getLong("challenge_dm_retry_delay_seconds", 30L));
            challengeDmMaxRetries = Math.toIntExact(toml.getLong("challenge_dm_max_retries", 3L));

            // Phase 4: Limbo command restriction
            limboServer = toml.getString("limbo_server", "limbo");
            List<String> allowedCmds = toml.getList("allowed_limbo_commands");
            if (allowedCmds != null && !allowedCmds.isEmpty()) {
                Set<String> cmds = new HashSet<>();
                for (String c : allowedCmds) {
                    if (c != null && !c.isBlank()) cmds.add(c.trim().toLowerCase(Locale.ROOT));
                }
                allowedLimboCommands = Set.copyOf(cmds);
            } else {
                allowedLimboCommands = Set.of("link", "discord", "survival");
            }

            // Phase 7: Chat signature handling (1.21.4+)
            stripChatSignatures = Boolean.TRUE.equals(toml.getBoolean("strip_chat_signatures", true));

            messagePrefix = toml.getString("message_prefix", "[Orbis] ");
            Toml msgSection = toml.getTable("messages");
            Map<String, String> loadedMessages = new ConcurrentHashMap<>();
            if (msgSection != null) {
                for (Map.Entry<String, Object> e : msgSection.toMap().entrySet()) {
                    if (e.getValue() instanceof String s && !s.isBlank()) {
                        loadedMessages.put(e.getKey(), s);
                    }
                }
            }
            messages = Map.copyOf(loadedMessages);
            Long scs = toml.getLong("social_cache_seconds", 5L);
            socialCacheSeconds = Math.max(1, Math.min(60, scs != null ? scs.intValue() : 5));

            mcLookupPathTemplate = toml.getString("mc_lookup_path_template", "/mc/lookup/{query}");

            friendsListPathTemplate = toml.getString("friends_list_path_template", "/social/friends/{uuid}");
            friendsRequestPath = toml.getString("friends_request_path", "/social/friends/request");
            friendsRespondPath = toml.getString("friends_respond_path", "/social/friends/respond");
            friendsBlockPath = toml.getString("friends_block_path", "/social/friends/block");

            partyStatePathTemplate = toml.getString("party_state_path_template", "/social/party/{uuid}");
            partyInvitesPathTemplate = toml.getString("party_invites_path_template", "/social/party/invites/{uuid}");
            partyCreatePath = toml.getString("party_create_path", "/social/party/create");
            partyInvitePath = toml.getString("party_invite_path", "/social/party/invite");
            partyRespondPath = toml.getString("party_respond_path", "/social/party/respond");
            partyLeavePath = toml.getString("party_leave_path", "/social/party/leave");

            proxy.getConsoleCommandSource().sendMessage(Component.text(
                    "[OrbisProxyLink] Identity mode active: " + identityMode
                            + " (offline strategy=" + offlineIdentityStrategy
                            + ", floodgate_enabled=" + floodgateEnabled + ")",
                    NamedTextColor.GRAY));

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

    private void hookFloodgate() {
        if (!floodgateEnabled) {
            floodgateApiAvailable = false;
            return;
        }
        try {
            Class.forName("org.geysermc.floodgate.api.FloodgateApi");
            floodgateApiAvailable = true;
            proxy.getConsoleCommandSource().sendMessage(Component.text(
                    "[OrbisProxyLink] FloodgateApi detected. Bedrock spoof detection active.",
                    NamedTextColor.GRAY));
        } catch (ClassNotFoundException e) {
            floodgateApiAvailable = false;
            proxy.getConsoleCommandSource().sendMessage(Component.text(
                    "[OrbisProxyLink] WARNING: floodgate_enabled=true but Floodgate API not found. Bedrock-prefix logins will be rejected.",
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
    private String msg(String key, String fallback) {
        return msg(key, fallback, Map.of());
    }

    private String msg(String key, String fallback, Map<String, String> placeholders) {
        String raw = messages.getOrDefault(key, fallback);
        String out = raw;
        for (Map.Entry<String, String> e : placeholders.entrySet()) {
            out = out.replace("{" + e.getKey() + "}", e.getValue() == null ? "" : e.getValue());
        }
        return (messagePrefix == null ? "" : messagePrefix) + out;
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

        // Cracked-player verification gate: deny if not yet verified via Discord 2FA
        CachedAuthType authType = authTypeCache.get(player.getUsername().toLowerCase(Locale.ROOT));
        if (authType != null && "cracked".equals(authType.authType())) {
            if (!verifiedPlayers.contains(uuid)) {
                event.setResult(ServerPreConnectEvent.ServerResult.denied());
                player.sendMessage(Component.text(msg("cracked_not_verified",
                        "🔐 Please wait — your identity is being verified via Discord."),
                        NamedTextColor.GOLD));
                return;
            }
        }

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

        if (isAutoSendTarget(targetName) && !isAutoSendTargetAvailable()) {
            routeToHubOrDeny(event);
            queuePendingJoinIntent(uuid, targetName, 0, now);
            player.sendMessage(Component.text(msg("survival_down_hub", "⚠ Survival is currently restarting/unavailable. You are staying on hub for now."), NamedTextColor.YELLOW));
            return;
        }

        // No cache: route to hub (or deny) and verify asynchronously.
        routeToHubOrDeny(event);
        player.sendMessage(Component.text(msg("verifying_access", "🔎 Verifying access..."), NamedTextColor.GRAY));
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
            player.sendMessage(Component.text(msg("gate_maintenance", "🛠 This server is in maintenance."), NamedTextColor.YELLOW));
            player.sendMessage(Component.text(msg("gate_maintenance_hint", "Staff only. Try again later."), NamedTextColor.GRAY));
            return;
        }

        player.sendMessage(Component.text(msg("gate_link_required", "🔒 This server requires Discord linking."), NamedTextColor.RED));
        player.sendMessage(Component.text(msg("gate_link_hint", "Type /link to get your code."), NamedTextColor.GRAY));
    }

    // =========================
    // COMMAND: /survival
    // =========================

    private final class SurvivalCommand implements SimpleCommand {
        @Override
        public void execute(Invocation invocation) {
            CommandSource src = invocation.source();
            if (!(src instanceof Player player)) {
                src.sendMessage(Component.text(msg("players_only", "Players only."), NamedTextColor.RED));
                return;
            }

            Optional<RegisteredServer> srv = proxy.getServer(survivalServer);
            if (srv.isEmpty()) {
                player.sendMessage(Component.text("Survival server not found.", NamedTextColor.RED));
                return;
            }

            UUID uuid = player.getUniqueId();
            long now = System.currentTimeMillis();

            // Cracked-player verification gate: block /survival if not yet verified via Discord 2FA
            CachedAuthType authType = authTypeCache.get(player.getUsername().toLowerCase(Locale.ROOT));
            if (authType != null && "cracked".equals(authType.authType())) {
                if (!verifiedPlayers.contains(uuid)) {
                    player.sendMessage(Component.text(msg("cracked_not_verified",
                            "🔐 Please wait — your identity is being verified via Discord."),
                            NamedTextColor.GOLD));
                    return;
                }
            }

            CachedDecision cd = accessCache.get(uuid);
            if (cd != null && cd.expiresAtMs() > now) {
                if (cd.allowed() || (cd.maintenance() && player.hasPermission(maintenanceBypassPermission))) {
                    if (isAutoSendTarget(survivalServer) && !isAutoSendTargetAvailable()) {
                        queuePendingJoinIntent(uuid, survivalServer, 0, now);
                        player.sendMessage(Component.text(msg("survival_down_hub", "⚠ Survival is currently restarting/unavailable. You are staying on hub for now."), NamedTextColor.YELLOW));
                        return;
                    }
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
                src.sendMessage(Component.text(msg("maintenance_not_configured", "Maintenance command is not configured."), NamedTextColor.RED));
                return;
            }

            // Staff-only: require permission if invoked by a player (console is always allowed).
            if (player != null && !player.hasPermission(maintenanceManagePermission)) {
                src.sendMessage(Component.text(msg("no_permission", "No permission."), NamedTextColor.RED));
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
            src.sendMessage(Component.text(msg("maintenance_request", "🛠 Maintenance {mode} → {server}", Map.of("mode", displayMode, "server", server)), NamedTextColor.GRAY));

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
                        replyTo.sendMessage(Component.text(msg("maintenance_failed", "⚠ Maintenance request failed."), NamedTextColor.RED));
                        return;
                    }

                    boolean maint = jsonBool(obj, "maintenance", false);
                    String state = maint ? "ON" : "OFF";

                    if (finalMode.equals("status")) {
                        replyTo.sendMessage(Component.text(msg("maintenance_status", "🛠 {server} maintenance: {state}", Map.of("server", finalServer, "state", state)), maint ? NamedTextColor.YELLOW : NamedTextColor.GREEN));
                        return;
                    }

                    // Policy changed: clear caches so joins reflect immediately.
                    accessCache.clear();

                    replyTo.sendMessage(Component.text(msg("maintenance_updated", "✅ {server} maintenance is now {state}", Map.of("server", finalServer, "state", state)), maint ? NamedTextColor.YELLOW : NamedTextColor.GREEN));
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
                src.sendMessage(Component.text(msg("players_only", "Players only."), NamedTextColor.RED));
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
                player.sendMessage(Component.text(msg("already_has_access", "✅ You already have access."), NamedTextColor.GREEN));
                player.sendMessage(Component.text(msg("use_survival", "Use /survival to join."), NamedTextColor.GRAY));
                return;
            }

            String ign = player.getUsername();
            player.sendMessage(Component.text(msg("requesting_link_code", "⏳ Requesting link code..."), NamedTextColor.GRAY));

            createLinkCodeAsync(resolveIdentityEnvelope(uuid, ign)).whenComplete((code, ex) -> {
                proxy.getScheduler().buildTask(OrbisProxyLink.this, () -> {
                    Optional<Player> p = proxy.getPlayer(uuid);
                    if (p.isEmpty()) return;

                    if (ex != null || code == null) {
                        p.get().sendMessage(Component.text(msg("link_service_unreachable", "⚠ Unable to reach link service. Try again later."), NamedTextColor.RED));
                        return;
                    }

                    // Edge Case 8/9 – Relink Hijack / Race guard:
                    // Bot returns "already_linked" when the UUID is already associated with a
                    // Discord account.  The player must /unlink from Discord first.
                    if ("already_linked".equals(code)) {
                        p.get().sendMessage(Component.text(
                                msg("already_linked_discord",
                                        "⚠ This account is already linked to a Discord user. "
                                        + "The original owner must use /unlink in Discord before you can link."),
                                NamedTextColor.RED));
                        return;
                    }

                    p.get().sendMessage(Component.text(msg("link_code", "🔗 Link Code: ", Map.of()), NamedTextColor.GOLD)
                            .append(Component.text(code, NamedTextColor.YELLOW)
                                    .decorate(TextDecoration.UNDERLINED)
                                    .clickEvent(ClickEvent.copyToClipboard(code))
                                    .hoverEvent(HoverEvent.showText(Component.text("Click to copy code", NamedTextColor.GRAY)))));
                    p.get().sendMessage(Component.text("📋 Discord command: ", NamedTextColor.GRAY)
                            .append(Component.text("/link " + code, NamedTextColor.WHITE)
                                    .decorate(TextDecoration.UNDERLINED)
                                    .clickEvent(ClickEvent.copyToClipboard("/link " + code))
                                    .hoverEvent(HoverEvent.showText(Component.text("Click to copy command", NamedTextColor.GRAY)))));
                    if (discordInviteUrl != null && !discordInviteUrl.isBlank()) {
                        p.get().sendMessage(Component.text("📎 Join Discord: ", NamedTextColor.GOLD)
                                .append(Component.text(discordInviteUrl, NamedTextColor.AQUA)
                                        .decorate(TextDecoration.UNDERLINED)
                                        .clickEvent(ClickEvent.openUrl(discordInviteUrl))
                                        .hoverEvent(HoverEvent.showText(Component.text("Click to open in browser", NamedTextColor.GRAY)))));
                    }
                    p.get().sendMessage(Component.text(msg("link_waiting_confirm", "⏳ You will get a confirmation here once linked."), NamedTextColor.GRAY));

                    startPollingForAccess(uuid);
                }).schedule();
            });
        }
    }

    // =========================
    
    // =========================
    // COMMAND: /discord
    // =========================

    private final class DiscordCommand implements SimpleCommand {
        @Override
        public void execute(Invocation invocation) {
            CommandSource src = invocation.source();
            if (!(src instanceof Player player)) {
                src.sendMessage(Component.text(msg("players_only", "Players only."), NamedTextColor.RED));
                return;
            }
            if (discordInviteUrl == null || discordInviteUrl.isBlank()) {
                player.sendMessage(Component.text(msg("discord_not_configured", "Discord link is not configured."), NamedTextColor.RED));
                return;
            }
            player.sendMessage(Component.text("🟣 Join our Discord Server", NamedTextColor.LIGHT_PURPLE)
                    .decorate(TextDecoration.BOLD)
                    .clickEvent(ClickEvent.openUrl(discordInviteUrl))
                    .hoverEvent(HoverEvent.showText(Component.text("Click to open in browser", NamedTextColor.GRAY))));
            player.sendMessage(Component.text("   " + discordInviteUrl, NamedTextColor.AQUA)
                    .decorate(TextDecoration.UNDERLINED)
                    .clickEvent(ClickEvent.copyToClipboard(discordInviteUrl))
                    .hoverEvent(HoverEvent.showText(Component.text("Click to copy link", NamedTextColor.GRAY))));
        }
    }

    // =========================
    // COMMAND: /friend
    // =========================

    private final class FriendCommand implements SimpleCommand {
        @Override
        public void execute(Invocation invocation) {
            CommandSource src = invocation.source();
            if (!(src instanceof Player player)) {
                src.sendMessage(Component.text(msg("players_only", "Players only."), NamedTextColor.RED));
                return;
            }
            if (!enableSocial) {
                player.sendMessage(Component.text("Social features are disabled.", NamedTextColor.GRAY));
                return;
            }

            String[] args = invocation.arguments();
            String sub = (args.length >= 1) ? args[0].toLowerCase(Locale.ROOT) : "help";

            if (sub.equals("help")) {
                player.sendMessage(Component.text("👥 /friend list", NamedTextColor.AQUA));
                player.sendMessage(Component.text("👥 /friend add <player>", NamedTextColor.AQUA));
                player.sendMessage(Component.text("👥 /friend accept <player>", NamedTextColor.AQUA));
                player.sendMessage(Component.text("👥 /friend deny <player>", NamedTextColor.AQUA));
                player.sendMessage(Component.text("👥 /friend block <player>", NamedTextColor.AQUA));
                player.sendMessage(Component.text("👥 /friend unblock <player>", NamedTextColor.AQUA));
                return;
            }

            UUID self = player.getUniqueId();

            if (sub.equals("list")) {
                player.sendMessage(Component.text("👥 Fetching friends...", NamedTextColor.GRAY));
                socialFriendsAsync(resolveIdentityEnvelope(self, player.getUsername())).whenComplete((obj, ex) -> {
                    proxy.getScheduler().buildTask(OrbisProxyLink.this, () -> {
                        if (proxy.getPlayer(self).isEmpty()) return;
                        if (ex != null || obj == null) {
                            player.sendMessage(Component.text("⚠ Friends service unavailable.", NamedTextColor.RED));
                            return;
                        }
                        JsonArray friends = obj.has("friends") && obj.get("friends").isJsonArray() ? obj.getAsJsonArray("friends") : new JsonArray();
                        JsonArray reqs = obj.has("requests") && obj.get("requests").isJsonArray() ? obj.getAsJsonArray("requests") : new JsonArray();

                        player.sendMessage(Component.text("👥 Friends: " + friends.size(), NamedTextColor.AQUA));

                        int shown = 0;
                        for (var el : friends) {
                            if (shown >= 20) break;
                            if (el == null || !el.isJsonObject()) continue;
                            JsonObject f = el.getAsJsonObject();
                            String ign = jsonStr(f, "ign", "");
                            boolean online = jsonBool(f, "online", false);
                            String server = jsonStr(f, "server", "");
                            Component line = Component.text("• ", NamedTextColor.DARK_GRAY)
                                    .append(Component.text(ign.isBlank() ? "(unknown)" : ign, online ? NamedTextColor.GREEN : NamedTextColor.GRAY));
                            if (online && !server.isBlank()) {
                                line = line.append(Component.text(" @ ", NamedTextColor.DARK_GRAY))
                                           .append(Component.text(server, NamedTextColor.GOLD));
                            }
                            player.sendMessage(line);
                            shown++;
                        }
                        if (friends.size() > shown) {
                            player.sendMessage(Component.text("… +" + (friends.size() - shown) + " more", NamedTextColor.DARK_GRAY));
                        }

                        if (reqs.size() > 0) {
                            player.sendMessage(Component.text("📨 Requests: " + reqs.size(), NamedTextColor.YELLOW));
                            int rshown = 0;
                            for (var el : reqs) {
                                if (rshown >= 10) break;
                                if (el == null || !el.isJsonObject()) continue;
                                JsonObject r = el.getAsJsonObject();
                                String ign = jsonStr(r, "ign", "");
                                player.sendMessage(Component.text("• " + (ign.isBlank() ? "(unknown)" : ign) + "  (/friend accept " + ign + ")", NamedTextColor.YELLOW));
                                rshown++;
                            }
                        }
                    }).schedule();
                });
                return;
            }

            if (args.length < 2) {
                player.sendMessage(Component.text("Usage: /friend " + sub + " <player>", NamedTextColor.RED));
                return;
            }

            String targetInput = args[1].trim();
            if (targetInput.isBlank()) {
                player.sendMessage(Component.text("Bad player.", NamedTextColor.RED));
                return;
            }

            resolveAccountLookupCandidatesAsync(targetInput).whenComplete((matches, ex) -> {
                proxy.getScheduler().buildTask(OrbisProxyLink.this, () -> {
                    if (proxy.getPlayer(self).isEmpty()) return;
                    if (ex != null) {
                        player.sendMessage(Component.text("⚠ Unable to resolve that player.", NamedTextColor.RED));
                        return;
                    }
                    AccountLookupRecord target = chooseLookupCandidate(targetInput, matches);
                    if (target == null) {
                        if (matches != null && matches.size() > 1) {
                            player.sendMessage(Component.text("Multiple accounts matched. Use name#platform or exact identity_key:", NamedTextColor.YELLOW));
                            for (AccountLookupRecord m : matches.stream().limit(5).toList()) {
                                player.sendMessage(Component.text("• " + m.choiceToken() + " (" + m.identityKey() + ")", NamedTextColor.GRAY));
                            }
                        } else {
                            player.sendMessage(Component.text("No account matched. Use exact identity_key or name#platform.", NamedTextColor.RED));
                        }
                        return;
                    }

                    String path;
                    JsonObject body = new JsonObject();

                    switch (sub) {
                        case "add", "request" -> {
                            path = friendsRequestPath;
                            body.addProperty("from_uuid", self.toString());
                            addCanonicalTarget(body, "to", target);
                        }
                        case "accept" -> {
                            path = friendsRespondPath;
                            body.addProperty("to_uuid", self.toString());
                            body.addProperty("accept", true);
                            addCanonicalTarget(body, "from", target);
                        }
                        case "deny" -> {
                            path = friendsRespondPath;
                            body.addProperty("to_uuid", self.toString());
                            body.addProperty("accept", false);
                            addCanonicalTarget(body, "from", target);
                        }
                        case "block" -> {
                            path = friendsBlockPath;
                            body.addProperty("uuid", self.toString());
                            body.addProperty("block", true);
                            addCanonicalTarget(body, "target", target);
                        }
                        case "unblock" -> {
                            path = friendsBlockPath;
                            body.addProperty("uuid", self.toString());
                            body.addProperty("block", false);
                            addCanonicalTarget(body, "target", target);
                        }
                        default -> {
                            player.sendMessage(Component.text("Unknown subcommand.", NamedTextColor.RED));
                            return;
                        }
                    }

                    if (path == null || path.isBlank()) {
                        player.sendMessage(Component.text("Social API paths are not configured.", NamedTextColor.RED));
                        return;
                    }

                    postJsonAsync(path, body.toString(), resolveIdentityEnvelope(self, player.getUsername())).whenComplete((obj, ex2) -> {
                        proxy.getScheduler().buildTask(OrbisProxyLink.this, () -> {
                            if (proxy.getPlayer(self).isEmpty()) return;
                            if (ex2 != null || obj == null) {
                                player.sendMessage(Component.text("⚠ Social request failed.", NamedTextColor.RED));
                                return;
                            }
                            boolean ok = jsonBool(obj, "ok", false);
                            String status = jsonStr(obj, "status", ok ? "ok" : "failed");
                            player.sendMessage(Component.text((ok ? "✅ " : "⚠ ") + status, ok ? NamedTextColor.GREEN : NamedTextColor.RED));
                        }).schedule();
                    });
                }).schedule();
            });
        }

        @Override
        public List<String> suggest(Invocation invocation) {
            String[] args = invocation.arguments();
            List<String> subs = List.of("list", "add", "accept", "deny", "block", "unblock");
            if (args.length == 0) return subs;
            if (args.length == 1) return filterPrefix(subs, args[0]);
            if (args.length == 2) {
                String p = args[1].toLowerCase(Locale.ROOT);
                return proxy.getAllPlayers().stream()
                        .map(Player::getUsername)
                        .filter(n -> n != null && n.toLowerCase(Locale.ROOT).startsWith(p))
                        .limit(20)
                        .toList();
            }
            return List.of();
        }
    }

    // =========================
    // COMMAND: /party
    // =========================

    private final class PartyCommand implements SimpleCommand {
        @Override
        public void execute(Invocation invocation) {
            CommandSource src = invocation.source();
            if (!(src instanceof Player player)) {
                src.sendMessage(Component.text(msg("players_only", "Players only."), NamedTextColor.RED));
                return;
            }
            if (!enableSocial) {
                player.sendMessage(Component.text("Social features are disabled.", NamedTextColor.GRAY));
                return;
            }

            String[] args = invocation.arguments();
            String sub = (args.length >= 1) ? args[0].toLowerCase(Locale.ROOT) : "help";

            UUID self = player.getUniqueId();

            if (sub.equals("help")) {
                player.sendMessage(Component.text("🎉 /party create", NamedTextColor.AQUA));
                player.sendMessage(Component.text("🎉 /party invite <player>", NamedTextColor.AQUA));
                player.sendMessage(Component.text("🎉 /party accept [player]", NamedTextColor.AQUA));
                player.sendMessage(Component.text("🎉 /party deny [player]", NamedTextColor.AQUA));
                player.sendMessage(Component.text("🎉 /party list", NamedTextColor.AQUA));
                player.sendMessage(Component.text("🎉 /party warp", NamedTextColor.AQUA));
                player.sendMessage(Component.text("🎉 /party leave", NamedTextColor.AQUA));
                player.sendMessage(Component.text("🎉 /pc <message>", NamedTextColor.AQUA));
                return;
            }

            if (sub.equals("list")) {
                player.sendMessage(Component.text("🎉 Fetching party...", NamedTextColor.GRAY));
                socialPartyAsync(resolveIdentityEnvelope(self, player.getUsername())).whenComplete((obj, ex) -> {
                    proxy.getScheduler().buildTask(OrbisProxyLink.this, () -> {
                        if (proxy.getPlayer(self).isEmpty()) return;
                        if (ex != null || obj == null) {
                            player.sendMessage(Component.text("⚠ Party service unavailable.", NamedTextColor.RED));
                            return;
                        }
                        partyCachePut(obj);

                        if (!jsonBool(obj, "in_party", false)) {
                            player.sendMessage(Component.text("🎉 You are not in a party.", NamedTextColor.GRAY));
                            return;
                        }

                        String leader = jsonStr(obj, "leader_uuid", "");
                        player.sendMessage(Component.text("🎉 Party", NamedTextColor.AQUA)
                                .append(Component.text(" (leader: " + leader + ")", NamedTextColor.DARK_GRAY)));

                        JsonArray members = obj.has("members") && obj.get("members").isJsonArray() ? obj.getAsJsonArray("members") : new JsonArray();
                        int shown = 0;
                        for (var el : members) {
                            if (shown >= 20) break;
                            if (el == null || !el.isJsonObject()) continue;
                            JsonObject m = el.getAsJsonObject();
                            String ign = jsonStr(m, "ign", "");
                            boolean online = jsonBool(m, "online", false);
                            String server = jsonStr(m, "server", "");
                            String role = jsonStr(m, "role", "member");
                            Component line = Component.text("• ", NamedTextColor.DARK_GRAY)
                                    .append(Component.text(ign.isBlank() ? "(unknown)" : ign, online ? NamedTextColor.GREEN : NamedTextColor.GRAY))
                                    .append(Component.text(" [" + role + "]", NamedTextColor.DARK_GRAY));
                            if (online && !server.isBlank()) {
                                line = line.append(Component.text(" @ ", NamedTextColor.DARK_GRAY))
                                           .append(Component.text(server, NamedTextColor.GOLD));
                            }
                            player.sendMessage(line);
                            shown++;
                        }
                    }).schedule();
                });
                return;
            }

            if (sub.equals("create")) {
                String json = "{\"uuid\":\"" + self + "\"}";
                postJsonAsync(partyCreatePath, json, resolveIdentityEnvelope(self, player.getUsername())).whenComplete((obj, ex) -> {
                    proxy.getScheduler().buildTask(OrbisProxyLink.this, () -> {
                        if (proxy.getPlayer(self).isEmpty()) return;
                        if (ex != null || obj == null) {
                            player.sendMessage(Component.text("⚠ Party create failed.", NamedTextColor.RED));
                            return;
                        }
                        partyCachePut(obj);
                        player.sendMessage(Component.text("✅ Party ready.", NamedTextColor.GREEN));
                    }).schedule();
                });
                return;
            }

            if (sub.equals("leave")) {
                String json = "{\"uuid\":\"" + self + "\"}";
                postJsonAsync(partyLeavePath, json, resolveIdentityEnvelope(self, player.getUsername())).whenComplete((obj, ex) -> {
                    proxy.getScheduler().buildTask(OrbisProxyLink.this, () -> {
                        if (proxy.getPlayer(self).isEmpty()) return;
                        if (ex != null || obj == null) {
                            player.sendMessage(Component.text("⚠ Party leave failed.", NamedTextColor.RED));
                            return;
                        }
                        boolean ok = jsonBool(obj, "ok", false);
                        String status = jsonStr(obj, "status", ok ? "left" : "failed");
                        player.sendMessage(Component.text((ok ? "✅ " : "⚠ ") + status, ok ? NamedTextColor.GREEN : NamedTextColor.RED));
                        partyCache.remove(self);
                    }).schedule();
                });
                return;
            }

            if (sub.equals("warp")) {
                socialPartyAsync(resolveIdentityEnvelope(self, player.getUsername())).whenComplete((obj, ex) -> {
                    proxy.getScheduler().buildTask(OrbisProxyLink.this, () -> {
                        if (proxy.getPlayer(self).isEmpty()) return;
                        if (ex != null || obj == null) {
                            player.sendMessage(Component.text("⚠ Party service unavailable.", NamedTextColor.RED));
                            return;
                        }
                        if (!jsonBool(obj, "in_party", false)) {
                            player.sendMessage(Component.text("You are not in a party.", NamedTextColor.RED));
                            return;
                        }
                        String leaderStr = jsonStr(obj, "leader_uuid", "");
                        UUID leader;
                        try { leader = UUID.fromString(leaderStr); } catch (Exception e) {
                            player.sendMessage(Component.text("Invalid leader.", NamedTextColor.RED));
                            return;
                        }
                        Optional<Player> leaderP = proxy.getPlayer(leader);
                        if (leaderP.isEmpty()) {
                            player.sendMessage(Component.text("Leader is offline.", NamedTextColor.RED));
                            return;
                        }
                        leaderP.get().getCurrentServer().ifPresentOrElse(cs -> {
                            player.createConnectionRequest(cs.getServer()).fireAndForget();
                            player.sendMessage(Component.text("✅ Warping to leader.", NamedTextColor.GREEN));
                        }, () -> player.sendMessage(Component.text("Leader has no server.", NamedTextColor.RED)));
                    }).schedule();
                });
                return;
            }

            // invite/accept/deny
            if (sub.equals("invite")) {
                if (args.length < 2) {
                    player.sendMessage(Component.text("Usage: /party invite <player>", NamedTextColor.RED));
                    return;
                }
                String targetInput = args[1].trim();
                resolveAccountLookupCandidatesAsync(targetInput).whenComplete((matches, ex) -> {
                    proxy.getScheduler().buildTask(OrbisProxyLink.this, () -> {
                        if (proxy.getPlayer(self).isEmpty()) return;
                        if (ex != null) {
                            player.sendMessage(Component.text("⚠ Unable to resolve that player.", NamedTextColor.RED));
                            return;
                        }
                        AccountLookupRecord target = chooseLookupCandidate(targetInput, matches);
                        if (target == null) {
                            if (matches != null && matches.size() > 1) {
                                player.sendMessage(Component.text("Multiple accounts matched. Use name#platform or exact identity_key:", NamedTextColor.YELLOW));
                                for (AccountLookupRecord m : matches.stream().limit(5).toList()) {
                                    player.sendMessage(Component.text("• " + m.choiceToken() + " (" + m.identityKey() + ")", NamedTextColor.GRAY));
                                }
                            } else {
                                player.sendMessage(Component.text("No account matched. Use exact identity_key or name#platform.", NamedTextColor.RED));
                            }
                            return;
                        }
                        JsonObject body = new JsonObject();
                        body.addProperty("uuid", self.toString());
                        addCanonicalTarget(body, "target", target);
                        postJsonAsync(partyInvitePath, body.toString(), resolveIdentityEnvelope(self, player.getUsername())).whenComplete((obj, ex2) -> {
                            proxy.getScheduler().buildTask(OrbisProxyLink.this, () -> {
                                if (proxy.getPlayer(self).isEmpty()) return;
                                if (ex2 != null || obj == null) {
                                    player.sendMessage(Component.text("⚠ Invite failed.", NamedTextColor.RED));
                                    return;
                                }
                                boolean ok = jsonBool(obj, "ok", false);
                                String status = jsonStr(obj, "status", ok ? "invited" : "failed");
                                player.sendMessage(Component.text((ok ? "✅ " : "⚠ ") + status, ok ? NamedTextColor.GREEN : NamedTextColor.RED));
                            }).schedule();
                        });
                    }).schedule();
                });
                return;
            }

            if (sub.equals("accept") || sub.equals("deny")) {
                boolean accept = sub.equals("accept");
                String leaderFilter = args.length >= 2 ? args[1].trim() : "";

                proxy.getScheduler().buildTask(OrbisProxyLink.this, () -> {
                    if (proxy.getPlayer(self).isEmpty()) return;

                    socialPartyInvitesAsync(resolveIdentityEnvelope(self, player.getUsername())).whenComplete((invObj, ex2) -> {
                        proxy.getScheduler().buildTask(OrbisProxyLink.this, () -> {
                            if (proxy.getPlayer(self).isEmpty()) return;
                            if (ex2 != null || invObj == null) {
                                player.sendMessage(Component.text("⚠ Invite list unavailable.", NamedTextColor.RED));
                                return;
                            }
                            JsonArray invites = invObj.has("invites") && invObj.get("invites").isJsonArray()
                                    ? invObj.getAsJsonArray("invites") : new JsonArray();

                            String partyId = findMatchingInvitePartyId(invites, leaderFilter, player);
                            if (partyId == null) {
                                return;
                            }

                            String json = "{\"uuid\":\"" + self + "\",\"party_id\":\"" + escapeJson(partyId) + "\",\"accept\":" + accept + "}";
                            postJsonAsync(partyRespondPath, json, resolveIdentityEnvelope(self, player.getUsername())).whenComplete((resp, ex3) -> {
                                proxy.getScheduler().buildTask(OrbisProxyLink.this, () -> {
                                    if (proxy.getPlayer(self).isEmpty()) return;
                                    if (ex3 != null || resp == null) {
                                        player.sendMessage(Component.text("⚠ Party response failed.", NamedTextColor.RED));
                                        return;
                                    }
                                    boolean ok = jsonBool(resp, "ok", false);
                                    String status = jsonStr(resp, "status", ok ? (accept ? "joined" : "denied") : "failed");
                                    player.sendMessage(Component.text((ok ? "✅ " : "⚠ ") + status, ok ? NamedTextColor.GREEN : NamedTextColor.RED));
                                    if (accept) {
                                        socialPartyAsync(resolveIdentityEnvelope(self, player.getUsername())).thenAccept(st -> partyCachePut(st));
                                    }
                                }).schedule();
                            });
                        }).schedule();
                    });
                }).schedule();
                return;
            }

            player.sendMessage(Component.text("Unknown subcommand. Try /party help", NamedTextColor.RED));
        }

        @Override
        public List<String> suggest(Invocation invocation) {
            String[] args = invocation.arguments();
            List<String> subs = List.of("help", "create", "invite", "accept", "deny", "list", "warp", "leave");
            if (args.length == 0) return subs;
            if (args.length == 1) return filterPrefix(subs, args[0]);
            if (args.length == 2) {
                String p = args[1].toLowerCase(Locale.ROOT);
                return proxy.getAllPlayers().stream()
                        .map(Player::getUsername)
                        .filter(n -> n != null && n.toLowerCase(Locale.ROOT).startsWith(p))
                        .limit(20)
                        .toList();
            }
            return List.of();
        }
    }

    // =========================
    // COMMAND: /pc (party chat)
    // =========================

    private final class PartyChatCommand implements SimpleCommand {
        @Override
        public void execute(Invocation invocation) {
            CommandSource src = invocation.source();
            if (!(src instanceof Player player)) {
                src.sendMessage(Component.text(msg("players_only", "Players only."), NamedTextColor.RED));
                return;
            }
            if (!enableSocial) {
                player.sendMessage(Component.text("Social features are disabled.", NamedTextColor.GRAY));
                return;
            }
            String[] args = invocation.arguments();
            if (args.length < 1) {
                player.sendMessage(Component.text("Usage: /pc <message>", NamedTextColor.RED));
                return;
            }
            UUID self = player.getUniqueId();
            String msg = String.join(" ", args).trim();
            if (msg.isBlank()) return;

            CachedParty cached = partyCacheGet(self);
            if (cached != null) {
                broadcastPartyChat(player, cached, msg);
                return;
            }

            socialPartyAsync(resolveIdentityEnvelope(self, player.getUsername())).whenComplete((obj, ex) -> {
                proxy.getScheduler().buildTask(OrbisProxyLink.this, () -> {
                    if (proxy.getPlayer(self).isEmpty()) return;
                    if (ex != null || obj == null) {
                        player.sendMessage(Component.text("⚠ Party service unavailable.", NamedTextColor.RED));
                        return;
                    }
                    if (!jsonBool(obj, "in_party", false)) {
                        player.sendMessage(Component.text("You are not in a party.", NamedTextColor.RED));
                        return;
                    }
                    partyCachePut(obj);
                    CachedParty c2 = partyCacheGet(self);
                    if (c2 == null) {
                        player.sendMessage(Component.text("⚠ Party cache miss.", NamedTextColor.RED));
                        return;
                    }
                    broadcastPartyChat(player, c2, msg);
                }).schedule();
            });
        }

        private void broadcastPartyChat(Player sender, CachedParty party, String msg) {
            Component prefix = Component.text("[Party] ", NamedTextColor.LIGHT_PURPLE);
            Component body = Component.text(sender.getUsername(), NamedTextColor.AQUA)
                    .append(Component.text(": ", NamedTextColor.GRAY))
                    .append(Component.text(msg, NamedTextColor.WHITE));
            Component full = prefix.append(body);

            for (UUID u : party.members()) {
                Optional<Player> p = proxy.getPlayer(u);
                p.ifPresent(pl -> pl.sendMessage(full));
            }
        }
    }


// LINK POLLING
    // =========================

    private void startPollingForAccess(UUID uuid) {
        // Cancel old poll task if exists.
        PollState old = pollTasks.remove(uuid);
        if (old != null) {
            try { old.task().cancel(); } catch (Exception ignored) {}
        }

        long start = System.currentTimeMillis();
        AtomicBoolean inFlight = new AtomicBoolean(false);

        ScheduledTask task = proxy.getScheduler().buildTask(this, () -> {
            Optional<Player> p = proxy.getPlayer(uuid);
            if (p.isEmpty()) {
                PollState st = pollTasks.remove(uuid);
                if (st != null) {
                    try { st.task().cancel(); } catch (Exception ignored) {}
                }
                return;
            }

            long elapsedSec = (System.currentTimeMillis() - start) / 1000L;
            if (elapsedSec >= pollTimeoutSeconds) {
                PollState st = pollTasks.remove(uuid);
                if (st != null) {
                    try { st.task().cancel(); } catch (Exception ignored) {}
                }
                p.get().sendMessage(Component.text(msg("link_timed_out", "⌛ Link timed out. Run /link again if needed."), NamedTextColor.YELLOW));
                return;
            }

            if (!inFlight.compareAndSet(false, true)) return;

            checkLinkStatusAsync(resolveIdentityEnvelope(uuid, p.get().getUsername())).whenComplete((linked, ex) -> {
                inFlight.set(false);

                if (ex != null) return;
                if (!Boolean.TRUE.equals(linked)) return;

                proxy.getScheduler().buildTask(OrbisProxyLink.this, () -> {
                    Optional<Player> p2 = proxy.getPlayer(uuid);
                    if (p2.isEmpty()) return;

                    PollState st = pollTasks.remove(uuid);
                    if (st != null) {
                        try { st.task().cancel(); } catch (Exception ignored) {}
                    }

                    // Grant LP group (best-effort)
                    maybeGrantLinkGroup(uuid);

                    // Mark as verified (initial link proves identity)
                    verifiedPlayers.add(uuid);

                    // Refresh access decision to pick up maintenance state.
                    refreshAccessAsync(uuid, survivalServer, false);

                    // Tell the player.
                    p2.get().sendMessage(Component.text(msg("linked_success", "✅ Linked!"), NamedTextColor.GREEN));
                    // If the server is in maintenance, the next /survival will show the reason.
                    p2.get().sendMessage(Component.text(msg("use_survival", "Use /survival to join."), NamedTextColor.GRAY));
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
                    String traceId = jsonStr(payload, "trace_id", jsonStr(action, "trace_id", ""));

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
                        ackActionAsync(id, ok, error, traceId);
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

    private void ackActionAsync(int id, boolean ok, String error, String traceId) {
        String path = actionAckPath;
        // Bot expects: {id, ok, error?}
        // Only send error when ok=false to avoid polluting last_error.
        String json;
        String trace = (traceId == null || traceId.isBlank()) ? "" : ",\"trace_id\":\"" + escapeJson(traceId) + "\"";
        if (ok) {
            json = "{\"id\":" + id + ",\"ok\":true" + trace + "}";
        } else {
            String e = (error == null || error.isBlank()) ? "failed" : error;
            json = "{\"id\":" + id + ",\"ok\":false,\"error\":\"" + escapeJson(e) + "\"" + trace + "}";
        }
        byte[] body = json.getBytes(StandardCharsets.UTF_8);

        HttpRequest req;
        try {
            req = signedRequest("POST", path, body, null)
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

    private CompletableFuture<JsonObject> getJsonAsync(String path, IdentityEnvelope identity) {
        byte[] body = new byte[0];
        HttpRequest req;
        try {
            req = signedRequest("GET", path, body, identity).GET().build();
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

    private CompletableFuture<JsonObject> postJsonAsync(String path, String json, IdentityEnvelope identity) {
        byte[] body = json.getBytes(StandardCharsets.UTF_8);
        HttpRequest req;
        try {
            req = signedRequest("POST", path, body, identity)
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

    private CompletableFuture<Void> sendPlayerSessionAsync(IdentityEnvelope identity, String server, String state) {
        if (playerSessionPath == null || playerSessionPath.isBlank()) {
            return CompletableFuture.completedFuture(null);
        }
        String s = server == null ? "" : server;
        String st = state == null ? "online" : state;
        JsonObject body = new JsonObject();
        body.addProperty("uuid", identity.javaUuid().toString());
        body.addProperty("ign", identity.username());
        body.addProperty("server", s);
        body.addProperty("state", st);
        addIdentityEnvelope(body, identity);
        return postJsonAsync(playerSessionPath, body.toString(), identity).thenApply(ignored -> null);
    }

    private CompletableFuture<List<AccountLookupRecord>> resolveAccountLookupCandidatesAsync(String query) {
        String raw = query == null ? "" : query.trim();
        if (raw.isBlank()) {
            return CompletableFuture.completedFuture(List.of());
        }
        Optional<Player> online = proxy.getPlayer(raw);
        if (online.isPresent()) {
            Player p = online.get();
            IdentityEnvelope identity = resolveIdentityEnvelope(p.getUniqueId(), p.getUsername());
            return CompletableFuture.completedFuture(List.of(new AccountLookupRecord(
                    identity.identityKey(),
                    identity.platform(),
                    identity.username(),
                    identity.javaUuid(),
                    identity.javaUuid())));
        }
        return lookupAccountsAsync(raw);
    }

    private AccountLookupRecord chooseLookupCandidate(String query, List<AccountLookupRecord> matches) {
        if (matches == null || matches.isEmpty()) return null;
        String raw = query == null ? "" : query.trim();
        if (looksLikeSpecificIdentity(raw)) {
            for (AccountLookupRecord match : matches) {
                if (raw.equalsIgnoreCase(match.identityKey()) || raw.equalsIgnoreCase(match.choiceToken())) {
                    return match;
                }
            }
            return null;
        }
        return matches.size() == 1 ? matches.get(0) : null;
    }

    private CompletableFuture<List<AccountLookupRecord>> lookupAccountsAsync(String query) {
        if (query == null || query.isBlank() || mcLookupPathTemplate == null || mcLookupPathTemplate.isBlank()) {
            return CompletableFuture.completedFuture(List.of());
        }
        String path = mcLookupPathTemplate.replace("{query}", escapePath(query.trim()));
        return getJsonAsync(path, null).thenApply(this::parseLookupRecords);
    }

    private List<AccountLookupRecord> parseLookupRecords(JsonObject obj) {
        if (obj == null) return List.of();
        JsonArray records = null;
        if (obj.has("accounts") && obj.get("accounts").isJsonArray()) {
            records = obj.getAsJsonArray("accounts");
        } else if (obj.has("matches") && obj.get("matches").isJsonArray()) {
            records = obj.getAsJsonArray("matches");
        }
        if (records == null) {
            AccountLookupRecord single = parseLookupRecord(obj);
            return single == null ? List.of() : List.of(single);
        }

        java.util.ArrayList<AccountLookupRecord> out = new java.util.ArrayList<>();
        for (var el : records) {
            if (el == null || !el.isJsonObject()) continue;
            AccountLookupRecord parsed = parseLookupRecord(el.getAsJsonObject());
            if (parsed != null) out.add(parsed);
        }
        return out;
    }

    private AccountLookupRecord parseLookupRecord(JsonObject obj) {
        if (obj == null) return null;
        String identityKey = jsonStr(obj, "identity_key", "");
        String platform = jsonStr(obj, "platform", "");
        String displayName = jsonStr(obj, "display_name", "");
        if (displayName.isBlank()) {
            displayName = jsonStr(obj, "username", "");
        }
        UUID javaUuid = parseUuidMaybe(jsonStr(obj, "java_uuid", ""));
        UUID legacyUuid = parseUuidMaybe(jsonStr(obj, "legacy_uuid", ""));
        if (legacyUuid == null) {
            legacyUuid = parseUuidMaybe(jsonStr(obj, "uuid", ""));
        }
        if (identityKey.isBlank() || platform.isBlank() || displayName.isBlank()) return null;
        return new AccountLookupRecord(identityKey, platform.toLowerCase(Locale.ROOT), displayName, javaUuid, legacyUuid);
    }

    private static UUID parseUuidMaybe(String raw) {
        if (raw == null || raw.isBlank()) return null;
        try {
            return UUID.fromString(raw);
        } catch (Exception ignored) {
            return null;
        }
    }

    private static boolean looksLikeSpecificIdentity(String token) {
        return token.contains("#") || token.contains(":") || token.length() >= 24;
    }

    private void addCanonicalTarget(JsonObject body, String prefix, AccountLookupRecord target) {
        if (body == null || prefix == null || target == null) return;
        body.addProperty(prefix + "_identity_key", target.identityKey());
        body.addProperty(prefix + "_platform", target.platform());
        body.addProperty(prefix + "_display_name", target.displayName());
        if (target.javaUuid() != null) {
            body.addProperty(prefix + "_java_uuid", target.javaUuid().toString());
        }
        if (target.legacyUuid() != null) {
            body.addProperty(prefix + "_uuid", target.legacyUuid().toString());
        }
    }

    private String findMatchingInvitePartyId(JsonArray invites, String leaderFilter, Player player) {
        if (invites == null || invites.isEmpty()) {
            player.sendMessage(Component.text("No pending invites.", NamedTextColor.YELLOW));
            return null;
        }

        if (leaderFilter == null || leaderFilter.isBlank()) {
            JsonObject first = invites.get(0).isJsonObject() ? invites.get(0).getAsJsonObject() : null;
            String firstParty = jsonStr(first, "party_id", "");
            if (!firstParty.isBlank()) return firstParty;
            player.sendMessage(Component.text("No pending invites.", NamedTextColor.YELLOW));
            return null;
        }

        String normalized = leaderFilter.trim().toLowerCase(Locale.ROOT);
        java.util.ArrayList<JsonObject> matches = new java.util.ArrayList<>();

        for (var el : invites) {
            if (el == null || !el.isJsonObject()) continue;
            JsonObject invite = el.getAsJsonObject();
            String partyId = jsonStr(invite, "party_id", "");
            if (partyId.isBlank()) continue;

            String leaderIdentity = jsonStr(invite, "leader_identity_key", "");
            String leaderPlatform = jsonStr(invite, "leader_platform", "").toLowerCase(Locale.ROOT);
            String leaderDisplay = jsonStr(invite, "leader_display_name", "");
            String legacyLeaderUuid = jsonStr(invite, "leader_uuid", "");
            String label = leaderDisplay.isBlank() ? "(unknown)" : leaderDisplay;
            String choice = leaderPlatform.isBlank() ? label : (label + "#" + leaderPlatform);

            boolean matched = normalized.equals(leaderIdentity.toLowerCase(Locale.ROOT))
                    || normalized.equals(choice.toLowerCase(Locale.ROOT))
                    || (!legacyLeaderUuid.isBlank() && normalized.equals(legacyLeaderUuid.toLowerCase(Locale.ROOT)));

            if (matched) {
                matches.add(invite);
            }
        }

        if (matches.isEmpty()) {
            player.sendMessage(Component.text("No invite matched that leader token.", NamedTextColor.RED));
            return null;
        }
        if (matches.size() > 1) {
            player.sendMessage(Component.text("Multiple invites matched. Use name#platform or exact identity key:", NamedTextColor.YELLOW));
            for (JsonObject invite : matches.stream().limit(5).toList()) {
                String leaderIdentity = jsonStr(invite, "leader_identity_key", "(unknown)");
                String leaderPlatform = jsonStr(invite, "leader_platform", "").toLowerCase(Locale.ROOT);
                String leaderDisplay = jsonStr(invite, "leader_display_name", "(unknown)");
                String choice = leaderPlatform.isBlank() ? leaderDisplay : (leaderDisplay + "#" + leaderPlatform);
                player.sendMessage(Component.text("• " + choice + " (" + leaderIdentity + ")", NamedTextColor.GRAY));
            }
            return null;
        }

        return jsonStr(matches.get(0), "party_id", "");
    }

    private CompletableFuture<JsonObject> socialFriendsAsync(IdentityEnvelope identity) {
        if (friendsListPathTemplate == null || friendsListPathTemplate.isBlank()) {
            return CompletableFuture.completedFuture(null);
        }
        String path = friendsListPathTemplate.replace("{uuid}", identity.javaUuid().toString());
        return getJsonAsync(path, identity);
    }

    private CompletableFuture<JsonObject> socialPartyAsync(IdentityEnvelope identity) {
        if (partyStatePathTemplate == null || partyStatePathTemplate.isBlank()) {
            return CompletableFuture.completedFuture(null);
        }
        String path = partyStatePathTemplate.replace("{uuid}", identity.javaUuid().toString());
        return getJsonAsync(path, identity);
    }

    private CompletableFuture<JsonObject> socialPartyInvitesAsync(IdentityEnvelope identity) {
        if (partyInvitesPathTemplate == null || partyInvitesPathTemplate.isBlank()) {
            return CompletableFuture.completedFuture(null);
        }
        String path = partyInvitesPathTemplate.replace("{uuid}", identity.javaUuid().toString());
        return getJsonAsync(path, identity);
    }

    private CachedParty partyCacheGet(UUID uuid) {
        CachedParty c = partyCache.get(uuid);
        if (c == null) return null;
        if (System.currentTimeMillis() > c.expiresAtMs()) {
            partyCache.remove(uuid);
            return null;
        }
        return c;
    }

    private void partyCachePut(JsonObject state) {
        if (state == null) return;
        if (!state.has("in_party") || !state.get("in_party").getAsBoolean()) {
            return;
        }
        String partyId = jsonStr(state, "party_id", "");
        String leaderStr = jsonStr(state, "leader_uuid", "");
        UUID leader = null;
        try { leader = UUID.fromString(leaderStr); } catch (Exception ignored) {}

        java.util.ArrayList<UUID> members = new java.util.ArrayList<>();
        if (state.has("members") && state.get("members").isJsonArray()) {
            try {
                JsonArray arr = state.getAsJsonArray("members");
                for (var el : arr) {
                    if (el == null || !el.isJsonObject()) continue;
                    String su = jsonStr(el.getAsJsonObject(), "uuid", "");
                    if (su.isBlank()) continue;
                    try { members.add(UUID.fromString(su)); } catch (Exception ignored) {}
                }
            } catch (Exception ignored) { }
        }
        if (members.isEmpty()) return;

        long exp = System.currentTimeMillis() + (socialCacheSeconds * 1000L);
        CachedParty c = new CachedParty(partyId, leader, java.util.List.copyOf(members), exp);
        for (UUID u : members) {
            partyCache.put(u, c);
        }
    }

    // =========================

    private CompletableFuture<AccessDecision> checkAccessAsync(IdentityEnvelope identity, String serverName) {
        String path = renderPath(accessCheckPathTemplate, identity.javaUuid(), serverName);
        byte[] body = new byte[0];

        HttpRequest req;
        try {
            req = signedRequest("GET", path, body, identity).GET().build();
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

    private CompletableFuture<Boolean> checkLinkStatusAsync(IdentityEnvelope identity) {
        String path = renderPath(linkStatusPathTemplate, identity.javaUuid(), survivalServer);
        byte[] body = new byte[0];

        HttpRequest req;
        try {
            req = signedRequest("GET", path, body, identity).GET().build();
        } catch (Exception ex) {
            return CompletableFuture.completedFuture(false);
        }

        return http.sendAsync(req, HttpResponse.BodyHandlers.ofString())
                .thenApply(res -> {
                    if (res.statusCode() != 200) return false;
                    JsonObject obj = JsonParser.parseString(res.body()).getAsJsonObject();
                    return jsonBool(obj, "survival_access", false)
                            || jsonBool(obj, "linked", false)
                            || jsonBool(obj, "allowed", false);
                })
                .exceptionally(ignored -> false);
    }

    private CompletableFuture<String> createLinkCodeAsync(IdentityEnvelope identity) {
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
            return CompletableFuture.completedFuture(null);
        }

        return http.sendAsync(req, HttpResponse.BodyHandlers.ofString())
                .thenApply(res -> {
                    // Edge Case 9 – Link Code Race / Relink Guard:
                    // A 409 means the UUID is already linked to a Discord account.
                    // Return a sentinel so the caller can display a specific message.
                    if (res.statusCode() == 409) return "already_linked";
                    if (res.statusCode() != 200) return null;
                    JsonObject obj = JsonParser.parseString(res.body()).getAsJsonObject();
                    return jsonStr(obj, "code", null);
                })
                .exceptionally(ignored -> null);
    }


    private CompletableFuture<JsonObject> maintenanceModeAsync(String server, String mode, UUID actorUuid, String reason) {
        String path = maintenanceModePath;
        if (path == null || path.isBlank()) {
            return CompletableFuture.completedFuture(null);
        }

        String json = "{\"server\":\"" + escapeJson(server) + "\",\"mode\":\"" + escapeJson(mode) + "\",\"actor_uuid\":\"" + actorUuid + "\"";
        if (reason != null && !reason.isBlank()) {
            json += ",\"reason\":\"" + escapeJson(reason) + "\"";
        }
        json += "}";

        byte[] body = json.getBytes(StandardCharsets.UTF_8);

        HttpRequest req;
        try {
            req = signedRequest("POST", path, body, null)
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
        checkAccessAsync(resolveIdentityEnvelope(uuid, resolveUsername(uuid)), serverName).whenComplete((dec, ex) -> {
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

                if (isAutoSendTarget(serverName) && !isAutoSendTargetAvailable()) {
                    queuePendingJoinIntent(uuid, serverName, 0, System.currentTimeMillis());
                    p.get().sendMessage(Component.text(msg("survival_down_hub", "⚠ Survival is currently restarting/unavailable. You are staying on hub for now."), NamedTextColor.YELLOW));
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

    private void startServerAvailabilityWatch() {
        int pollSeconds = Math.max(1, Math.min(5, retryBackoffMs / 1000));

        if (serverAvailabilityTask != null) {
            try { serverAvailabilityTask.cancel(); } catch (Exception ignored) {}
        }
        if (pendingIntentRetryTask != null) {
            try { pendingIntentRetryTask.cancel(); } catch (Exception ignored) {}
        }

        serverAvailabilityTask = proxy.getScheduler().buildTask(this, () ->
                pingServerAvailabilityAsync(autoSendTarget).whenComplete((available, ex) -> {
                    if (ex != null) return;
                    proxy.getScheduler().buildTask(this, () -> {
                        boolean previous = autoSendTargetAvailable.getAndSet(Boolean.TRUE.equals(available));
                        if (!previous && Boolean.TRUE.equals(available)) {
                            retryPendingJoinIntents();
                        }
                    }).schedule();
                })
        ).repeat(pollSeconds, TimeUnit.SECONDS).schedule();

        pendingIntentRetryTask = proxy.getScheduler().buildTask(this, this::retryPendingJoinIntents)
                .repeat(Math.max(1, pollSeconds), TimeUnit.SECONDS)
                .schedule();
    }

    private CompletableFuture<Boolean> pingServerAvailabilityAsync(String targetServerName) {
        Optional<RegisteredServer> srv = proxy.getServer(targetServerName);
        if (srv.isEmpty()) return CompletableFuture.completedFuture(false);
        return srv.get().ping().thenApply(ignored -> true).exceptionally(ignored -> false);
    }

    private boolean isAutoSendTarget(String serverName) {
        return serverName != null && autoSendTarget != null && serverName.equalsIgnoreCase(autoSendTarget);
    }

    private boolean isAutoSendTargetAvailable() {
        if (autoSendTarget == null || autoSendTarget.isBlank()) return false;
        return autoSendTargetAvailable.get();
    }

    private void queuePendingJoinIntent(UUID uuid, String targetServer, int retries, long nowMs) {
        long expiry = nowMs + (Math.max(10, reconnectGraceSeconds) * 1000L);
        pendingJoinIntents.put(uuid, new PendingJoinIntent(uuid, targetServer, expiry, Math.max(0, retries), nowMs));
    }

    private void retryPendingJoinIntents() {
        long now = System.currentTimeMillis();

        for (PendingJoinIntent intent : pendingJoinIntents.values()) {
            if (intent.expiresAtMs() <= now || intent.retries() >= Math.max(1, maxRetries)) {
                pendingJoinIntents.remove(intent.playerUuid());
                continue;
            }
            if (intent.nextAttemptAtMs() > now) continue;
            if (isAutoSendTarget(intent.targetServer()) && !isAutoSendTargetAvailable()) continue;

            Optional<Player> player = proxy.getPlayer(intent.playerUuid());
            if (player.isEmpty()) {
                pendingJoinIntents.remove(intent.playerUuid());
                continue;
            }

            Optional<RegisteredServer> target = proxy.getServer(intent.targetServer());
            if (target.isEmpty()) {
                pendingJoinIntents.remove(intent.playerUuid());
                continue;
            }

            int nextRetries = intent.retries() + 1;
            long delay = Math.min(30_000L, Math.max(250L, retryBackoffMs) * (1L << Math.min(8, intent.retries())));
            long nextAttempt = now + delay;
            pendingJoinIntents.put(intent.playerUuid(), new PendingJoinIntent(intent.playerUuid(), intent.targetServer(), intent.expiresAtMs(), nextRetries, nextAttempt));

            player.get().sendMessage(Component.text(msg("survival_retry_connect", "✅ Survival is back. Reconnecting you now..."), NamedTextColor.GREEN));
            player.get().createConnectionRequest(target.get()).fireAndForget();
        }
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

    private String resolveUsername(UUID uuid) {
        return proxy.getPlayer(uuid).map(Player::getUsername).orElse(uuid.toString());
    }

    private IdentityEnvelope resolveIdentityEnvelope(UUID javaUuid, String username) {
        return resolveIdentityEnvelope(javaUuid, username, "online");
    }

    private IdentityEnvelope resolveIdentityEnvelope(UUID javaUuid, String username, String networkMode) {
        String name = (username == null || username.isBlank()) ? javaUuid.toString() : username;
        String normalizedName = name.toLowerCase(Locale.ROOT);
        String mode = "offline".equalsIgnoreCase(networkMode) ? "offline" : "online";
        String identityKey;
        if ("offline_uuid_v3".equals(offlineIdentityStrategy)) {
            identityKey = UUID.nameUUIDFromBytes(("OfflinePlayer:" + normalizedName).getBytes(StandardCharsets.UTF_8)).toString();
        } else {
            identityKey = normalizedName;
        }
        return new IdentityEnvelope(
                mode,
                "java",
                javaUuid,
                null,
                null,
                name,
                identityKey
        );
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

    private String normalizeIdentityMode(String raw) {
        String mode = raw == null ? "canonical" : raw.trim().toLowerCase(Locale.ROOT);
        if (!"canonical".equals(mode)) {
            throw new IllegalArgumentException("identity_mode must be 'canonical' (got: " + raw + ")");
        }
        return mode;
    }

    private String normalizeOfflineIdentityStrategy(String raw) {
        String strategy = raw == null ? "name_lower" : raw.trim().toLowerCase(Locale.ROOT);
        if (!"name_lower".equals(strategy) && !"offline_uuid_v3".equals(strategy)) {
            throw new IllegalArgumentException("offline_identity_strategy must be 'name_lower' or 'offline_uuid_v3' (got: " + raw + ")");
        }
        return strategy;
    }


    // =========================
    // SIGNATURE v2
    // =========================

    private void refreshConfigBundleAsync() {
        CompletableFuture.runAsync(() -> {
            try {
                String path = (configBundlePathTemplate == null ? "/config/bundle/velocity/{server}" : configBundlePathTemplate)
                        .replace("{server}", proxyActionName == null ? "proxy" : proxyActionName);
                HttpRequest req = signedRequest("GET", path, new byte[0]).GET().timeout(apiTimeout).build();
                HttpResponse<String> resp = http.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
                if (resp.statusCode() != 200) return;
                JsonObject bundle = JsonParser.parseString(resp.body()).getAsJsonObject();
                if (!verifyConfigBundle(bundle)) return;

                JsonObject unsigned = bundle.deepCopy();
                unsigned.remove("signature");
                activeConfigVersion = bundle.get("version").getAsInt();
                activeConfigHash = sha256Hex(unsigned.toString().getBytes(StandardCharsets.UTF_8));
                reportAppliedConfig();
            } catch (Exception ignored) {
            }
        });
    }

    private boolean verifyConfigBundle(JsonObject bundle) throws Exception {
        if (bundle == null || !bundle.has("signature") || !bundle.has("keyId")) return false;
        if (!configSigningKeyId.equals(bundle.get("keyId").getAsString())) return false;
        JsonObject unsigned = bundle.deepCopy();
        String sig = unsigned.get("signature").getAsString();
        unsigned.remove("signature");
        String expected = hmacHex(configSigningSecret, sha256Hex(unsigned.toString().getBytes(StandardCharsets.UTF_8)));
        return expected.equalsIgnoreCase(sig);
    }

    private void reportAppliedConfig() {
        try {
            JsonObject body = new JsonObject();
            body.addProperty("agentType", "velocity");
            body.addProperty("server", proxyActionName == null ? "proxy" : proxyActionName);
            body.addProperty("nodeId", InetAddress.getLocalHost().getHostName());
            body.addProperty("configVersion", activeConfigVersion);
            body.addProperty("configHash", activeConfigHash);
            body.addProperty("keyId", configSigningKeyId);
            byte[] bodyBytes = body.toString().getBytes(StandardCharsets.UTF_8);
            HttpRequest req = signedRequest("POST", configReportAppliedPath, bodyBytes)
                    .timeout(apiTimeout)
                    .POST(HttpRequest.BodyPublishers.ofByteArray(bodyBytes))
                    .build();
            http.send(req, HttpResponse.BodyHandlers.discarding());
        } catch (Exception ignored) {
        }
    }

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
                .header("User-Agent", "OrbisProxyLink/1.2.0")
                .header("X-Orbis-KeyId", keyId)
                .header(HDR_TS, String.valueOf(ts))
                .header(HDR_NONCE, nonce)
                .header(HDR_SIG, sig);

        if (identity != null) {
            builder.header("X-Orbis-Network-Mode", identity.networkMode());
            builder.header("X-Orbis-Platform", identity.platform());
            builder.header("X-Orbis-Java-UUID", identity.javaUuid().toString());
            builder.header("X-Orbis-Username", identity.username());
            builder.header("X-Orbis-Identity-Key", identity.identityKey());
            builder.header("X-Orbis-Floodgate-UUID", identity.floodgateUuid() == null ? "" : identity.floodgateUuid());
            builder.header("X-Orbis-XUID", identity.xuid() == null ? "" : identity.xuid());
        }
        return builder;
    }

    private String hmacHex(String msg) throws Exception {
        return hmacHex(sharedSecret, msg);
    }

    private String hmacHex(String secret, String msg) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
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

    
    private static String forceHttpsBaseUrl(String input) {
        if (input == null || input.isBlank()) return "https://127.0.0.1:8765";
        if (input.regionMatches(true, 0, "http://", 0, 7)) {
            return "https://" + input.substring(7);
        }
        return input;
    }

    private static String escapePath(String s) {
        try {
            return java.net.URLEncoder.encode(s == null ? "" : s, StandardCharsets.UTF_8);
        } catch (Exception ignored) {
            return "";
        }
    }

    private static String escapeJson(String s) {
        return s == null ? "" : s.replace("\\", "\\\\").replace("\"", "\\\"");
    }
}
