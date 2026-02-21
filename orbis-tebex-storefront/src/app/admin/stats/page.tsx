import { promises as fs } from "fs";
import path from "path";
import Link from "next/link";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { isAdminDiscordId } from "@/lib/admin";

export const runtime = "nodejs";

const ANALYTICS_PATH = path.join(process.cwd(), "data", "analytics.ndjson");

function summarize(lines: string[]) {
  const counts: Record<string, number> = {};
  const byItem: Record<string, number> = {};
  let lastTs = 0;

  for (const line of lines) {
    if (!line.trim()) continue;
    try {
      const e = JSON.parse(line);
      const name = typeof e?.event === "string" ? e.event : "unknown";
      counts[name] = (counts[name] ?? 0) + 1;
      const ts = typeof e?.ts === "number" ? e.ts : 0;
      if (ts > lastTs) lastTs = ts;

      if (name === "add_to_cart") {
        const key = typeof e?.props?.key === "string" ? e.props.key : null;
        if (key) byItem[key] = (byItem[key] ?? 0) + 1;
      }
    } catch {
      // ignore
    }
  }

  const topItems = Object.entries(byItem)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10);

  return { counts, topItems, lastTs };
}

export default async function AdminStatsPage() {
  const session = await getServerSession(authOptions);
  const discordId = (session as any)?.discordId as string | undefined;
  if (!session || !isAdminDiscordId(discordId)) {
    return (
      <main className="mx-auto max-w-3xl px-5 py-10">
        <h1 className="text-2xl font-semibold">Stats</h1>
        <p className="mt-2 text-white/70">Forbidden.</p>
      </main>
    );
  }

  let raw = "";
  try {
    raw = await fs.readFile(ANALYTICS_PATH, "utf8");
  } catch {
    raw = "";
  }

  const lines = raw.split("\n").filter(Boolean);
  const { counts, topItems, lastTs } = summarize(lines);

  return (
    <main className="mx-auto max-w-3xl px-5 py-10">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Stats</h1>
        <Link className="text-sm text-white/70 hover:text-white" href="/admin">
          Back
        </Link>
      </div>

      <p className="mt-2 text-white/60">
        Lightweight NDJSON counters. Last event: {lastTs ? new Date(lastTs).toLocaleString() : "none"}.
      </p>

      <div className="mt-6 grid gap-3">
        <div className="rounded-xl border border-white/10 bg-white/5 p-4">
          <div className="text-sm text-white/60">Totals</div>
          <div className="mt-2 grid grid-cols-2 gap-2 text-sm">
            <div className="rounded-lg bg-black/20 p-2">
              <div className="text-white/60">page_view</div>
              <div className="text-lg font-semibold">{counts.page_view ?? 0}</div>
            </div>
            <div className="rounded-lg bg-black/20 p-2">
              <div className="text-white/60">add_to_cart</div>
              <div className="text-lg font-semibold">{counts.add_to_cart ?? 0}</div>
            </div>
            <div className="rounded-lg bg-black/20 p-2">
              <div className="text-white/60">begin_checkout</div>
              <div className="text-lg font-semibold">{counts.begin_checkout ?? 0}</div>
            </div>
            <div className="rounded-lg bg-black/20 p-2">
              <div className="text-white/60">events</div>
              <div className="text-lg font-semibold">{lines.length}</div>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-white/5 p-4">
          <div className="text-sm text-white/60">Top items (adds)</div>
          <div className="mt-2 space-y-2 text-sm">
            {topItems.length === 0 ? (
              <div className="text-white/60">No add_to_cart events yet.</div>
            ) : (
              topItems.map(([key, n]) => (
                <div key={key} className="flex items-center justify-between rounded-lg bg-black/20 p-2">
                  <div className="font-mono text-white/80">{key}</div>
                  <div className="font-semibold">{n}</div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
