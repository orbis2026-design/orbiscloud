package net.orbis;

import org.bukkit.Bukkit;
import org.bukkit.Location;
import org.bukkit.entity.Entity;
import org.bukkit.plugin.Plugin;

import java.util.Objects;
import java.util.concurrent.TimeUnit;

/**
 * Folia-safe scheduling wrapper.
 *
 * Design goals:
 *  - Single API for Paper + Folia (Paper internally emulates these schedulers).
 *  - Keep server-thread work on the GlobalRegionScheduler.
 *  - Keep I/O and network work on the AsyncScheduler.
 *  - Provide opt-in helpers for Region/Entity scheduling for future development.
 *
 * References:
 *  - Paper docs: "Supporting Paper and Folia" (Schedulers + isFolia detection)
 */
public final class OrbisSchedulers {

    private OrbisSchedulers() {}

    /** Detect Folia at runtime (works on Paper too, but returns false). */
    public static boolean isFolia() {
        try {
            Class.forName("io.papermc.paper.threadedregions.RegionizedServer");
            return true;
        } catch (ClassNotFoundException e) {
            return false;
        }
    }

    // -------------------------
    // Global (server) scheduler
    // -------------------------

    /** Run on the global region (console commands, misc global state). */
    public static void runGlobalNow(final Plugin plugin, final Runnable run) {
        Objects.requireNonNull(plugin, "plugin");
        Objects.requireNonNull(run, "run");
        Bukkit.getGlobalRegionScheduler().execute(plugin, run);
    }

    /** Run repeating on global region, tick-based. */
    public static void runGlobalFixedRateTicks(final Plugin plugin, final Runnable run,
                                               final long initialDelayTicks, final long periodTicks) {
        Objects.requireNonNull(plugin, "plugin");
        Objects.requireNonNull(run, "run");
        Bukkit.getGlobalRegionScheduler().runAtFixedRate(plugin, task -> run.run(), initialDelayTicks, periodTicks);
    }

    /** Cancel all global region tasks owned by this plugin. */
    public static void cancelGlobal(final Plugin plugin) {
        Objects.requireNonNull(plugin, "plugin");
        Bukkit.getGlobalRegionScheduler().cancelTasks(plugin);
    }

    // -------------------------
    // Async scheduler
    // -------------------------

    /** Run asynchronously immediately (HTTP, DB, disk, JSON, hashing). */
    public static void runAsyncNow(final Plugin plugin, final Runnable run) {
        Objects.requireNonNull(plugin, "plugin");
        Objects.requireNonNull(run, "run");
        Bukkit.getAsyncScheduler().runNow(plugin, task -> run.run());
    }

    /** Run asynchronously at fixed rate in seconds. */
    public static void runAsyncFixedRateSeconds(final Plugin plugin, final Runnable run,
                                                final long initialDelaySeconds, final long periodSeconds) {
        Objects.requireNonNull(plugin, "plugin");
        Objects.requireNonNull(run, "run");
        Bukkit.getAsyncScheduler().runAtFixedRate(plugin, task -> run.run(), initialDelaySeconds, periodSeconds, TimeUnit.SECONDS);
    }

    /** Cancel all async tasks owned by this plugin. */
    public static void cancelAsync(final Plugin plugin) {
        Objects.requireNonNull(plugin, "plugin");
        Bukkit.getAsyncScheduler().cancelTasks(plugin);
    }

    // -------------------------
    // Region / Entity helpers
    // -------------------------

    /**
     * Run on the owning region of the given location (block/chunk/world state).
     * Do NOT use this for entities; use {@link #runOnEntityNextTick(Plugin, Entity, Runnable)}.
     */
    public static void runAtLocation(final Plugin plugin, final Location location, final Runnable run) {
        Objects.requireNonNull(plugin, "plugin");
        Objects.requireNonNull(location, "location");
        Objects.requireNonNull(run, "run");
        Bukkit.getRegionScheduler().execute(plugin, location, run);
    }

    /** Run on the owning region of the entity, next tick. */
    public static boolean runOnEntityNextTick(final Plugin plugin, final Entity entity, final Runnable run) {
        Objects.requireNonNull(plugin, "plugin");
        Objects.requireNonNull(entity, "entity");
        Objects.requireNonNull(run, "run");
        // Delay values < 1 are treated as 1 tick per API docs.
        return entity.getScheduler().execute(plugin, run, null, 1L);
    }

    // -------------------------
    // Convenience: cancel all
    // -------------------------

    /** Cancel all known task types for this plugin. */
    public static void cancelAll(final Plugin plugin) {
        try { cancelAsync(plugin); } catch (Throwable ignored) {}
        try { cancelGlobal(plugin); } catch (Throwable ignored) {}
        // If any legacy BukkitScheduler tasks exist (older builds), cancel them too.
        try { Bukkit.getScheduler().cancelTasks(plugin); } catch (Throwable ignored) {}
    }
}
