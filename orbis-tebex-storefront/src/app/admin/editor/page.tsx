"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSession, signIn } from "next-auth/react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

type AssetItem = { name: string; url: string; size: number; mtimeMs: number };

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

  const [tab, setTab] = useState<"editor" | "assets">("editor");
  const [text, setText] = useState<string>("{");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [gateError, setGateError] = useState<string | null>(null);

  const [assets, setAssets] = useState<AssetItem[]>([]);
  const [assetBusy, setAssetBusy] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);

  const jsonStatus = useMemo(() => safePrettyJson(text), [text]);
  const lineCount = useMemo(() => Math.max(1, text.split("\n").length), [text]);

  useEffect(() => {
    let alive = true;

    async function load() {
      if (status === "loading") return;
      if (status === "unauthenticated") {
        alive && setGateError("Sign in with Discord to access admin.");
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

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const key = e.key.toLowerCase();
      const isSave = (e.ctrlKey || e.metaKey) && key === "s";
      const isFormat = (e.ctrlKey || e.metaKey) && e.shiftKey && key === "f";
      if (isSave) {
        e.preventDefault();
        save();
      }
      if (isFormat) {
        e.preventDefault();
        format();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, status]);

  useEffect(() => {
    if (tab !== "assets") return;
    let alive = true;
    (async () => {
      try {
        const res = await fetch("/api/admin/assets", { cache: "no-store" });
        if (!res.ok) return;
        const body = await res.json().catch(() => ({}));
        const items = Array.isArray(body?.items) ? (body.items as AssetItem[]) : [];
        alive && setAssets(items);
      } catch {
        // ignore
      }
    })();
    return () => {
      alive = false;
    };
  }, [tab]);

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

  async function validateOnly() {
    const pretty = safePrettyJson(text);
    if (!pretty.ok) {
      toast.error("Config is not valid JSON.", { description: pretty.error });
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/admin/site-config?dryRun=1", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: pretty.value,
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        toast.error("Validation failed", { description: body?.error ? String(body.error) : `HTTP ${res.status}` });
        return;
      }
      toast.success("Config validated", { description: "Schema check passed." });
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
    toast.message("Formatted JSON");
  }

  function insertAtCursor(snippet: string) {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart ?? text.length;
    const end = el.selectionEnd ?? text.length;
    const next = text.slice(0, start) + snippet + text.slice(end);
    setText(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + snippet.length;
      el.setSelectionRange(pos, pos);
    });
  }

  async function uploadAsset(file: File) {
    setAssetBusy(true);
    try {
      const fd = new FormData();
      fd.set("file", file);
      const res = await fetch("/api/admin/assets", { method: "POST", body: fd });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error("Upload failed", { description: body?.error ? String(body.error) : `HTTP ${res.status}` });
        return;
      }
      toast.success("Uploaded", { description: body?.url });
      setAssets((prev) => [{ name: body.name, url: body.url, size: 0, mtimeMs: Date.now() }, ...prev]);
    } finally {
      setAssetBusy(false);
    }
  }

  async function deleteAsset(name: string) {
    setAssetBusy(true);
    try {
      const res = await fetch(`/api/admin/assets/${encodeURIComponent(name)}`, { method: "DELETE" });
      if (res.ok) {
        setAssets((prev) => prev.filter((a) => a.name !== name));
      }
    } finally {
      setAssetBusy(false);
    }
  }

  if (loading) {
    return <div className="rounded-3xl border border-white/10 bg-card p-6">Loading…</div>;
  }

  if (gateError) {
    return (
      <div className="rounded-3xl border border-white/10 bg-card p-6">
        <div className="text-sm text-white/80">Access blocked: {gateError}</div>
        {status === "unauthenticated" ? (
          <div className="mt-3">
            <Button onClick={() => signIn("discord")}>Sign in with Discord</Button>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-3xl border border-white/10 bg-card p-6 shadow-soft">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-2">
            <h1 className="text-xl font-semibold">Storefront Admin</h1>
            <p className="text-sm text-white/70">
              Edit <span className="font-mono text-white/85">data/site-config.json</span>, upload assets, validate schema.
            </p>
            <p className="text-xs text-white/50">
              Shortcuts: <span className="font-mono">Ctrl/Cmd+S</span> save, <span className="font-mono">Ctrl/Cmd+Shift+F</span> format.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => setTab("editor")} variant={tab === "editor" ? "default" : "secondary"}>
              Editor
            </Button>
            <Button onClick={() => setTab("assets")} variant={tab === "assets" ? "default" : "secondary"}>
              Assets
            </Button>
          </div>
        </div>
      </div>

      {tab === "editor" ? (
        <div className="rounded-3xl border border-white/10 bg-card p-6 shadow-soft">
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={save} disabled={busy}>
              {busy ? "Saving…" : "Save"}
            </Button>
            <Button variant="secondary" onClick={validateOnly} disabled={busy}>
              Validate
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

          <div className="mt-4 overflow-hidden rounded-2xl border border-white/10 bg-bg/30">
            <div className="flex">
              <div
                ref={gutterRef}
                className="max-h-[65vh] overflow-hidden border-r border-white/10 bg-black/25 px-3 py-4 font-mono text-[11px] leading-5 text-white/30"
              >
                {Array.from({ length: lineCount }).map((_, i) => (
                  <div key={i}>{i + 1}</div>
                ))}
              </div>
              <textarea
                ref={textareaRef}
                value={text}
                onChange={(e) => setText(e.target.value)}
                spellCheck={false}
                onScroll={(e) => {
                  const top = (e.target as HTMLTextAreaElement).scrollTop;
                  if (gutterRef.current) gutterRef.current.scrollTop = top;
                }}
                className="h-[65vh] w-full resize-none bg-transparent px-4 py-4 font-mono text-[12px] leading-5 text-white/90 outline-none"
              />
            </div>
          </div>

          <div className="mt-3 flex flex-wrap gap-2 text-xs text-white/60">
            <Button size="sm" variant="secondary" onClick={() => insertAtCursor("\n\"logoUrl\": \"/uploads/logo.png\",\n")}
            >
              Insert logoUrl
            </Button>
            <Button size="sm" variant="secondary" onClick={() => insertAtCursor("\n\"backgroundImageUrl\": \"/uploads/bg.jpg\",\n")}
            >
              Insert backgroundImageUrl
            </Button>
            <Button size="sm" variant="secondary" onClick={() => insertAtCursor("\n\"iconUrl\": \"/uploads/icon.png\",\n")}
            >
              Insert iconUrl
            </Button>
            <Button size="sm" variant="secondary" onClick={() => insertAtCursor('\n"blurb": "Short value statement.",\n')}>
              Insert blurb
            </Button>
            <Button size="sm" variant="secondary" onClick={() => insertAtCursor('\n"maxQty": 1,\n')}>
              Insert maxQty
            </Button>
            <Button size="sm" variant="secondary" onClick={() => insertAtCursor('\n"gradientFrom": "#38bdf8",\n"gradientTo": "#60a5fa",\n')}>
              Insert gradientFrom/To
            </Button>
          </div>
        </div>
      ) : (
        <div className="rounded-3xl border border-white/10 bg-card p-6 shadow-soft">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="text-sm font-medium">Assets</div>
              <div className="text-xs text-white/60">Upload icons/backgrounds to /public/uploads.</div>
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm hover:bg-white/10">
              <input
                type="file"
                accept="image/*,.svg"
                className="hidden"
                disabled={assetBusy}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) uploadAsset(f);
                  e.currentTarget.value = "";
                }}
              />
              <span>{assetBusy ? "Working…" : "Upload"}</span>
            </label>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {assets.map((a) => (
              <div key={a.name} className="rounded-2xl border border-white/10 bg-black/25 p-3">
                <div className="aspect-[16/9] overflow-hidden rounded-xl bg-black/40">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={a.url} alt={a.name} className="h-full w-full object-cover" />
                </div>
                <div className="mt-2 truncate text-xs text-white/70" title={a.name}>
                  {a.name}
                </div>

                <div className="mt-2 flex flex-wrap gap-2">
                  <Button size="sm" variant="secondary" onClick={() => navigator.clipboard.writeText(a.url)}>
                    Copy URL
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => insertAtCursor(`\n\"iconUrl\": \"${a.url}\",\n`)}>
                    Insert iconUrl
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => insertAtCursor(`\n\"backgroundImageUrl\": \"${a.url}\",\n`)}>
                    Insert BG
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => deleteAsset(a.name)}>
                    Delete
                  </Button>
                </div>
              </div>
            ))}

            {assets.length === 0 ? <div className="text-sm text-white/60">No uploads yet.</div> : null}
          </div>
        </div>
      )}
    </div>
  );
}
