"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

type LinkedAccount = {
  uuid: string;
  ign: string;
  discordId: string;
  survivalAccess: boolean;
};

type LookupResponse = {
  accounts: LinkedAccount[];
};

export default function ReceiverLookupClient() {
  const [discordAccessToken, setDiscordAccessToken] = useState("");
  const [expectedDiscordId, setExpectedDiscordId] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [accounts, setAccounts] = useState<LinkedAccount[]>([]);

  const hasQuery = useMemo(() => discordAccessToken.trim().length > 0, [discordAccessToken]);

  async function onLookup() {
    setLoading(true);
    setError(null);
    setAccounts([]);

    try {
      const res = await fetch("/api/orbis/linked", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          discordAccessToken: discordAccessToken.trim(),
          expectedDiscordId: expectedDiscordId.trim() || undefined,
        }),
      });

      const data = (await res.json().catch(() => null)) as LookupResponse | { error?: unknown } | null;
      if (!res.ok) {
        throw new Error(typeof (data as any)?.error === "string" ? (data as any).error : "Lookup failed");
      }

      setAccounts(Array.isArray((data as LookupResponse)?.accounts) ? (data as LookupResponse).accounts : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unexpected error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="text-lg font-semibold">Receiver lookup (Orbis Cloud)</div>
          <div className="mt-1 text-sm text-white/60">
            Milestone 1 tool for staff to validate Discord-to-Minecraft links through signed Signature v2 requests.
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 md:grid-cols-2">
            <label className="space-y-2">
              <div className="text-xs text-white/60">Discord OAuth Access Token *</div>
              <Input
                type="password"
                value={discordAccessToken}
                onChange={(e) => setDiscordAccessToken(e.target.value)}
                placeholder="Paste temporary bearer token"
                autoComplete="off"
              />
            </label>

            <label className="space-y-2">
              <div className="text-xs text-white/60">Expected Discord ID (optional)</div>
              <Input
                value={expectedDiscordId}
                onChange={(e) => setExpectedDiscordId(e.target.value)}
                placeholder="e.g. 123456789012345678"
                autoComplete="off"
              />
            </label>
          </div>

          <div className="flex items-center gap-3">
            <Button onClick={onLookup} disabled={!hasQuery || loading}>
              {loading ? "Checking..." : "Lookup linked accounts"}
            </Button>
            <div className="text-xs text-white/50">Token is sent server-side only to Orbis Cloud.</div>
          </div>

          {error ? <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200">{error}</div> : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="text-base font-semibold">Linked accounts</div>
          <div className="mt-1 text-sm text-white/60">Use this output to confirm receiver UUID before checkout ops.</div>
        </CardHeader>
        <CardContent>
          {accounts.length === 0 ? (
            <div className="rounded-xl border border-white/10 bg-white/5 p-4 text-sm text-white/60">No results yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead>
                  <tr className="border-b border-white/10 text-white/55">
                    <th className="py-2 pr-3 font-medium">IGN</th>
                    <th className="py-2 pr-3 font-medium">UUID</th>
                    <th className="py-2 pr-3 font-medium">Discord ID</th>
                    <th className="py-2 font-medium">Survival access</th>
                  </tr>
                </thead>
                <tbody>
                  {accounts.map((a) => (
                    <tr key={a.uuid} className="border-b border-white/5 last:border-b-0">
                      <td className="py-2 pr-3 font-medium">{a.ign}</td>
                      <td className="py-2 pr-3 font-mono text-xs text-white/80">{a.uuid}</td>
                      <td className="py-2 pr-3 font-mono text-xs text-white/70">{a.discordId}</td>
                      <td className="py-2">{a.survivalAccess ? "Yes" : "No"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
