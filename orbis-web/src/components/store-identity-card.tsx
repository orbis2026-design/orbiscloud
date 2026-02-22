"use client";

import { useEffect, useMemo, useState } from "react";
import { signIn, useSession } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

type LinkedAccount = {
  uuid: string;
  ign: string;
  discordId: string;
  survivalAccess: boolean;
};

const STORAGE_KEY = "orbis.receiver";

function headUrl(uuid: string) {
  return `https://mc-heads.net/avatar/${encodeURIComponent(uuid)}/64`;
}

export function StoreIdentityCard() {
  const { data: session, status } = useSession();
  const [accounts, setAccounts] = useState<LinkedAccount[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState(0);
  const [receiverIgn, setReceiverIgn] = useState("");
  const [giftIgn, setGiftIgn] = useState("");

  const active = accounts[selected];

  useEffect(() => {
    if (status !== "authenticated") return;

    setLoading(true);
    fetch("/api/orbis/linked", { cache: "no-store" })
      .then(async (r) => {
        const data = await r.json().catch(() => null);
        if (!r.ok) throw new Error((data as any)?.error || "Failed to load linked account");
        return data as { accounts: LinkedAccount[] };
      })
      .then((data) => {
        setAccounts(Array.isArray(data.accounts) ? data.accounts : []);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Unexpected error"))
      .finally(() => setLoading(false));
  }, [status]);

  useEffect(() => {
    if (!active) return;
    setReceiverIgn(active.ign);
  }, [active]);

  useEffect(() => {
    if (!active || !receiverIgn.trim()) return;
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ uuid: active.uuid, ign: receiverIgn.trim(), discordId: active.discordId }),
    );
  }, [active, receiverIgn]);

  const discordId = useMemo(() => session?.discordId || active?.discordId || "", [session?.discordId, active?.discordId]);

  if (status === "loading") {
    return <div className="h-24 animate-pulse rounded-2xl border border-white/10 bg-white/5" />;
  }

  if (status !== "authenticated") {
    return (
      <Card>
        <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="text-base font-semibold">Link your Discord to continue</div>
            <div className="mt-1 text-sm text-white/60">We use your Discord identity to load linked Minecraft UUIDs.</div>
          </div>
          <Button onClick={() => signIn("discord")}>Connect Discord</Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-white/85">Linked identity</div>
            <div className="text-xs text-white/55">Discord ID: {discordId || "unknown"}</div>
          </div>
          {loading ? <div className="text-xs text-white/50">Loading linked accounts…</div> : null}
        </div>

        {accounts.length > 0 && active ? (
          <div className="space-y-3 rounded-xl border border-white/10 bg-black/20 p-3">
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={headUrl(active.uuid)} alt={active.ign} className="h-10 w-10 rounded-md border border-white/10" />
              <div>
                <div className="font-semibold">{active.ign}</div>
                <div className="font-mono text-xs text-white/60">{active.uuid}</div>
              </div>
              {accounts.length > 1 ? (
                <select
                  value={String(selected)}
                  onChange={(e) => setSelected(Number(e.target.value) || 0)}
                  className="ml-auto rounded-lg border border-white/10 bg-slate-950 px-2 py-1 text-xs"
                >
                  {accounts.map((a, i) => (
                    <option value={i} key={a.uuid}>{a.ign}</option>
                  ))}
                </select>
              ) : null}
            </div>

            <div className="grid gap-2 md:grid-cols-2">
              <label className="space-y-1">
                <div className="text-xs text-white/55">Receiver username (editable)</div>
                <Input value={receiverIgn} onChange={(e) => setReceiverIgn(e.target.value)} placeholder="Minecraft username" />
              </label>
              <label className="space-y-1">
                <div className="text-xs text-white/55">Gift username (optional)</div>
                <Input value={giftIgn} onChange={(e) => setGiftIgn(e.target.value)} placeholder="Gift to friend" />
              </label>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-amber-300/20 bg-amber-300/10 p-3 text-sm text-amber-100">
            No linked Minecraft account found yet. Link via Discord bot, then refresh.
          </div>
        )}

        {error ? <div className="text-sm text-red-300">{error}</div> : null}
      </CardContent>
    </Card>
  );
}
