"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Method = {
  id: string;
  type: string;
  createdAt: string;
  lastUsedAt: string | null;
};

export function OwnerVerifyForm({ next }: { next: string }) {
  const router = useRouter();
  const [methods, setMethods] = useState<Method[]>([]);
  const [selectedMethod, setSelectedMethod] = useState<string>("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const selected = useMemo(
    () => methods.find((m) => m.id === selectedMethod),
    [methods, selectedMethod],
  );

  async function startChallenge() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/mfa/challenge", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? "Failed to start MFA challenge");
        return;
      }
      setMethods((data.methods ?? []) as Method[]);
      setSelectedMethod((data.methods?.[0]?.id as string) ?? "");
    } catch {
      setError("Failed to start MFA challenge");
    } finally {
      setLoading(false);
    }
  }

  async function verifyChallenge() {
    if (!selectedMethod) {
      setError("Select an MFA method");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/mfa/challenge/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ methodId: selectedMethod, code, scope: "OWNER" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? "Invalid MFA challenge");
        return;
      }
      router.replace(next);
      router.refresh();
    } catch {
      setError("Failed to verify MFA challenge");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div>
        <div className="text-2xl font-semibold">Owner MFA Verification</div>
        <div className="mt-1 text-sm text-white/60">
          Owner routes require a verified MFA privilege session bound to your current IP and
          browser.
        </div>
      </div>
      <Card>
        <CardContent className="space-y-4">
          <Button type="button" variant="subtle" disabled={loading} onClick={startChallenge}>
            {methods.length === 0 ? "Start MFA challenge" : "Refresh challenge"}
          </Button>

          {methods.length > 0 ? (
            <div className="space-y-3">
              <div>
                <div className="mb-1 text-xs text-white/60">MFA method</div>
                <select
                  value={selectedMethod}
                  onChange={(e) => setSelectedMethod(e.target.value)}
                  className="h-10 w-full rounded-xl border border-white/10 bg-white/5 px-3 text-sm text-white"
                >
                  {methods.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.type} •{" "}
                      {m.lastUsedAt
                        ? `last used ${new Date(m.lastUsedAt).toLocaleString()}`
                        : "never used"}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="mb-1 text-xs text-white/60">One-time code</div>
                <Input
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  type="text"
                  inputMode="numeric"
                  placeholder="123456"
                  required
                />
              </div>

              <Button
                type="button"
                variant="subtle"
                disabled={loading || !selected || code.trim().length < 6}
                onClick={verifyChallenge}
              >
                Verify and Continue
              </Button>
            </div>
          ) : null}

          {error ? <div className="text-xs text-rose-300">{error}</div> : null}
        </CardContent>
      </Card>
    </div>
  );
}
