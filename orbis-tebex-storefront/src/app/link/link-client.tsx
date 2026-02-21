"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useSession, signIn } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { clearBasketIdent } from "@/lib/cart";
import { getIdentity, setIdentity, type OrbisIdentity } from "@/lib/identity";

type LinkedAccount = { uuid: string; ign: string; discordId: string };

async function api<T>(path: string): Promise<T> {
  const res = await fetch(path, { cache: "no-store" });
  if (!res.ok) throw new Error(await res.text().catch(() => ""));
  return res.json() as Promise<T>;
}

export default function LinkClient() {
  const { status, data } = useSession();
  const [accounts, setAccounts] = useState<LinkedAccount[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const router = useRouter();
  const sp = useSearchParams();
  const next = sp.get("next") || "/";

  const active = useMemo(() => getIdentity(), []);

  useEffect(() => {
    if (status !== "authenticated") return;
    setLoading(true);
    api<{ accounts: LinkedAccount[] }>("/api/orbis/linked")
      .then((r) => {
        setAccounts(r.accounts || []);
        setError(null);
      })
      .catch((e) => setError(String(e?.message || e)))
      .finally(() => setLoading(false));
  }, [status]);

  function select(a: LinkedAccount) {
    const id: OrbisIdentity = {
      uuid: a.uuid,
      ign: a.ign,
      discordId: a.discordId,
    };
    setIdentity(id);
    clearBasketIdent();
    router.push(next);
  }

  return (
    <div className="space-y-4">
      <div className="rounded-3xl border border-white/10 bg-card p-6">
        <h1 className="text-2xl font-semibold">Link</h1>
        <p className="mt-2 text-sm text-white/70">
          This store only fulfills purchases that come from the Orbis storefront. Connect Discord and pick your linked Minecraft account.
        </p>
      </div>

      {status !== "authenticated" ? (
        <div className="rounded-3xl border border-white/10 bg-card p-6">
          <div className="text-sm text-white/70">Discord sign-in required.</div>
          <div className="mt-4">
            <Button onClick={() => signIn("discord")}>Connect Discord</Button>
          </div>
        </div>
      ) : (
        <div className="rounded-3xl border border-white/10 bg-card p-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="text-sm text-white/70">Signed in</div>
              <div className="mt-1 text-base">
                {(data as any)?.discordUsername ? `@${(data as any).discordUsername}` : "Discord"}
              </div>
            </div>
            {active ? (
              <div className="text-right">
                <div className="text-sm text-white/70">Active identity</div>
                <div className="mt-1 font-medium">{active.ign}</div>
                <div className="text-xs text-white/50">{active.uuid}</div>
              </div>
            ) : null}
          </div>

          <div className="mt-6">
            <div className="text-sm font-medium">Choose linked account</div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {loading ? (
                <div className="rounded-2xl border border-white/10 bg-white/5 p-4 text-sm text-white/60">Loading…</div>
              ) : accounts.length ? (
                accounts.map((a) => (
                  <button
                    key={a.uuid}
                    onClick={() => select(a)}
                    className="group rounded-2xl border border-white/10 bg-black/10 p-4 text-left transition hover:bg-white/5"
                  >
                    <div className="flex items-center justify-between">
                      <div className="font-medium">{a.ign}</div>
                      <div className="text-xs text-white/50 group-hover:text-white/70">Select</div>
                    </div>
                    <div className="mt-2 text-xs text-white/50">{a.uuid}</div>
                  </button>
                ))
              ) : (
                <div className="rounded-2xl border border-white/10 bg-black/10 p-4 text-sm text-white/60">
                  No linked accounts found. Link your Discord in-game first.
                </div>
              )}
            </div>
            {error ? <div className="mt-3 text-sm text-red-300">{error}</div> : null}
          </div>
        </div>
      )}

      <div className="rounded-3xl border border-white/10 bg-card p-6">
        <div className="text-sm text-white/70">Why this exists</div>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-white/70">
          <li>Prevents spoofing: no Discord role grants without a verified network link.</li>
          <li>Enforces storefront-only purchases: classic Tebex store orders are rejected.</li>
          <li>Less support: fewer mismatched usernames, fewer delivery disputes.</li>
        </ul>
      </div>
    </div>
  );
}
