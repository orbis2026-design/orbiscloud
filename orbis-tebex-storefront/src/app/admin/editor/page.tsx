"use client";

import { useEffect, useMemo, useState } from "react";
import { useSession, signIn } from "next-auth/react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

function safePrettyJson(input: string): { ok: true; value: string } | { ok: false; error: string } {
  try {
    const obj = JSON.parse(input);
    return { ok: true, value: JSON.stringify(obj, null, 2) + "\n" };
  } catch (e: any) {
    return { ok: false, error: e?.message ?? "Invalid JSON" };
  }
}

export default function AdminEditorPage() {
  const { status } = useSession();

  const [text, setText] = useState<string>("{");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [gateError, setGateError] = useState<string | null>(null);

  const jsonStatus = useMemo(() => safePrettyJson(text), [text]);

  useEffect(() => {
    let alive = true;

    async function load() {
      if (status === "loading") return;
      if (status === "unauthenticated") {
        alive && setGateError("Sign in with Discord to access the editor.");
        alive && setLoading(false);
        return;
      }

      try {
        const res = await fetch("/api/admin/site-config", { cache: "no-store" });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          const msg = body?.error ? String(body.error) : `HTTP ${res.status}`;
          alive && setGateError(msg);
          alive && setLoading(false);
          return;
        }
        const cfg = await res.json();
        alive && setText(JSON.stringify(cfg, null, 2) + "\n");
      } catch (e: any) {
        alive && setGateError(e?.message ?? "Failed to load config");
      } finally {
        alive && setLoading(false);
      }
    }

    load();
    return () => {
      alive = false;
    };
  }, [status]);

  async function save() {
    const pretty = safePrettyJson(text);
    if (!pretty.ok) {
      toast.error("Config is not valid JSON.", { description: pretty.error });
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/admin/site-config", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: pretty.value,
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        toast.error("Save failed", { description: body?.error ? String(body.error) : `HTTP ${res.status}` });
        return;
      }

      toast.success("Saved", { description: "Reload the storefront to see changes." });
      setText(pretty.value);
    } catch (e: any) {
      toast.error("Save failed", { description: e?.message ?? "Unknown error" });
    } finally {
      setBusy(false);
    }
  }

  function format() {
    const pretty = safePrettyJson(text);
    if (!pretty.ok) {
      toast.error("Cannot format", { description: pretty.error });
      return;
    }
    setText(pretty.value);
  }

  return (
    <div className="space-y-4">
      <div className="rounded-3xl border border-white/10 bg-card p-6 shadow-soft">
        <div className="space-y-2">
          <h1 className="text-xl font-semibold">Storefront Editor</h1>
          <p className="text-sm text-white/70">
            Edit <span className="font-mono text-white/85">data/site-config.json</span> from the browser. Changes apply immediately
            (no rebuild) on a persistent host.
          </p>
          <p className="text-xs text-white/50">
            Access is restricted by <span className="font-mono">ADMIN_DISCORD_IDS</span> (comma-separated) in your environment.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="rounded-3xl border border-white/10 bg-card p-6">Loading…</div>
      ) : gateError ? (
        <div className="rounded-3xl border border-white/10 bg-card p-6">
          <div className="text-sm text-white/80">Access blocked: {gateError}</div>
          {status === "unauthenticated" ? (
            <div className="mt-3">
              <Button onClick={() => signIn("discord")}>Sign in with Discord</Button>
            </div>
          ) : null}
        </div>
      ) : (
        <div className="rounded-3xl border border-white/10 bg-card p-6 shadow-soft">
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={save} disabled={busy}>
              {busy ? "Saving…" : "Save"}
            </Button>
            <Button variant="ghost" onClick={format} disabled={busy}>
              Format JSON
            </Button>

            <div className="ml-auto text-xs">
              {jsonStatus.ok ? (
                <span className="text-emerald-200/80">Valid JSON</span>
              ) : (
                <span className="text-rose-200/80">Invalid JSON</span>
              )}
            </div>
          </div>

          {!jsonStatus.ok ? (
            <div className="mt-2 rounded-2xl border border-rose-500/20 bg-rose-500/10 p-3 text-xs text-rose-100/90">
              {jsonStatus.error}
            </div>
          ) : null}

          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            spellCheck={false}
            className="mt-4 h-[65vh] w-full resize-y rounded-2xl border border-white/10 bg-bg/40 p-4 font-mono text-[12px] leading-5 text-white/90 outline-none focus:border-white/20"
          />

          <div className="mt-3 text-xs text-white/50">
            Tip: keep this file pretty-printed. It stays readable in Git, and debuggable at 3AM.
          </div>
        </div>
      )}
    </div>
  );
}
