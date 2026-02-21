import Link from "next/link";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { isAdminDiscordId } from "@/lib/admin";
import { getSiteConfig } from "@/lib/site-config";
import { tebexGetCached } from "@/lib/tebex";
import type { TebexCategory } from "@/lib/tebex-types";
import { findPackageByNamePatterns, pickPackagePrice } from "@/lib/tebex-mapping";

export const runtime = "nodejs";

type Row = {
  category: string;
  key: string;
  title: string;
  patterns: string[];
  matchedName?: string;
  matchedId?: number | string;
  price?: string;
  status: "ok" | "missing" | "dup";
};

function money(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

export default async function AdminCatalogPage() {
  const session = await getServerSession(authOptions);
  const discordId = (session as any)?.discordId as string | undefined;

  if (!session || !isAdminDiscordId(discordId)) {
    return (
      <main className="mx-auto max-w-3xl px-5 py-10">
        <h1 className="text-2xl font-semibold">Catalog</h1>
        <p className="mt-2 text-white/70">Forbidden.</p>
      </main>
    );
  }

  const cfg = await getSiteConfig();
  const token = process.env.TEBEX_WEBSTORE_TOKEN!;
  let cats: TebexCategory[] = [];

  try {
    const data: any = await tebexGetCached(token, "/categories?includePackages=1", 60);
    cats = Array.isArray(data?.data) ? data.data : Array.isArray(data) ? data : [];
  } catch (e) {
    console.error(e);
  }

  const shopCats = Array.isArray((cfg as any)?.shop?.categories) ? (cfg as any).shop.categories : [];
  const rows: Row[] = [];

  for (const c of shopCats) {
    const items = Array.isArray(c?.items) ? c.items : [];
    for (const i of items) {
      const patterns = Array.isArray(i?.tebexNamePatterns) ? i.tebexNamePatterns.map(String) : [];
      const pkg = cats.length ? findPackageByNamePatterns(cats, patterns) : null;
      const status: Row["status"] = pkg ? "ok" : "missing";

      const priceInfo = pkg ? pickPackagePrice(pkg as any) : null;
      const price =
        priceInfo && typeof priceInfo.amount === "number" && typeof priceInfo.currency === "string"
          ? money(priceInfo.amount, priceInfo.currency)
          : undefined;
      rows.push({
        category: String(c?.key ?? ""),
        key: String(i?.key ?? ""),
        title: String(i?.title ?? ""),
        patterns,
        matchedName: pkg ? String((pkg as any).name ?? "") : undefined,
        matchedId: pkg ? ((pkg as any).package_id ?? (pkg as any).id) : undefined,
        price,
        status,
      });
    }
  }

  // Duplicate detection: multiple items mapping to same package.
  const byPkg = new Map<string, Row[]>();
  for (const r of rows) {
    if (!r.matchedId) continue;
    const k = String(r.matchedId);
    byPkg.set(k, [...(byPkg.get(k) ?? []), r]);
  }
  for (const [, list] of byPkg.entries()) {
    if (list.length > 1) {
      for (const r of list) r.status = "dup";
    }
  }

  const totals = {
    total: rows.length,
    ok: rows.filter((r) => r.status === "ok").length,
    missing: rows.filter((r) => r.status === "missing").length,
    dup: rows.filter((r) => r.status === "dup").length,
  };

  return (
    <main className="mx-auto max-w-6xl px-5 py-10">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Catalog</h1>
          <p className="mt-1 text-sm text-white/70">
            Verify that your config maps cleanly to Tebex packages. This page is a refund-prevention machine.
          </p>
        </div>
        <Link className="text-sm text-white/70 hover:text-white" href="/admin">
          Back
        </Link>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
          <div className="text-xs text-white/60">Total items</div>
          <div className="mt-1 text-lg font-semibold">{totals.total}</div>
        </div>
        <div className="rounded-2xl border border-emerald-400/20 bg-emerald-400/10 p-4">
          <div className="text-xs text-emerald-100/70">Matched</div>
          <div className="mt-1 text-lg font-semibold text-emerald-50">{totals.ok}</div>
        </div>
        <div className="rounded-2xl border border-rose-400/20 bg-rose-400/10 p-4">
          <div className="text-xs text-rose-100/70">Missing</div>
          <div className="mt-1 text-lg font-semibold text-rose-50">{totals.missing}</div>
        </div>
        <div className="rounded-2xl border border-amber-400/20 bg-amber-400/10 p-4">
          <div className="text-xs text-amber-100/70">Duplicates</div>
          <div className="mt-1 text-lg font-semibold text-amber-50">{totals.dup}</div>
        </div>
      </div>

      {!cats.length ? (
        <div className="mt-6 rounded-3xl border border-rose-500/20 bg-rose-500/10 p-5 text-sm text-rose-100/90">
          Could not load Tebex categories. Check your <span className="font-mono">TEBEX_WEBSTORE_TOKEN</span>.
        </div>
      ) : null}

      <div className="mt-6 overflow-hidden rounded-3xl border border-white/10 bg-card shadow-soft">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-white/10 bg-black/15">
            <tr className="text-white/70">
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Item</th>
              <th className="px-4 py-3">Patterns</th>
              <th className="px-4 py-3">Matched</th>
              <th className="px-4 py-3">Price</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.category}:${r.key}`} className="border-b border-white/5 last:border-b-0">
                <td className="px-4 py-3 text-white/70">{r.category}</td>
                <td className="px-4 py-3">
                  <div className="font-semibold text-white/90">{r.title}</div>
                  <div className="text-xs text-white/45 font-mono">{r.key}</div>
                </td>
                <td className="px-4 py-3 text-xs text-white/60">
                  {r.patterns.length ? r.patterns.join(" · ") : <span className="text-white/35">—</span>}
                </td>
                <td className="px-4 py-3">
                  {r.matchedName ? (
                    <div className="text-white/85">
                      {r.matchedName}
                      <div className="text-xs text-white/45 font-mono">{String(r.matchedId)}</div>
                    </div>
                  ) : (
                    <span className="text-white/35">—</span>
                  )}
                </td>
                <td className="px-4 py-3 text-white/70">{r.price ?? "—"}</td>
                <td className="px-4 py-3">
                  {r.status === "ok" ? (
                    <span className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-2 py-1 text-xs font-semibold text-emerald-100">
                      OK
                    </span>
                  ) : r.status === "dup" ? (
                    <span className="rounded-full border border-amber-400/20 bg-amber-400/10 px-2 py-1 text-xs font-semibold text-amber-100">
                      DUPLICATE
                    </span>
                  ) : (
                    <span className="rounded-full border border-rose-400/20 bg-rose-400/10 px-2 py-1 text-xs font-semibold text-rose-100">
                      MISSING
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-6 text-sm text-white/60">
        Fix mapping in <span className="font-mono">/admin/editor</span> under{" "}
        <span className="font-mono">shop.categories[].items[].tebexNamePatterns</span>.
      </div>
    </main>
  );
}
