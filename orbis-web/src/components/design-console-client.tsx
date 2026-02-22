"use client";

import { useMemo, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import type { DesignConsoleConfig } from "@/lib/design-console";

const tabs = ["Theme", "Typography", "Layout", "Components", "Motion", "Store UX"] as const;
type Tab = (typeof tabs)[number];

function SearchableAdvanced({
  search,
  children,
}: {
  search: string;
  children: React.ReactNode;
}) {
  const text = String(children).toLowerCase();
  if (!search.trim()) return <>{children}</>;
  return text.includes(search.toLowerCase()) ? <>{children}</> : null;
}

export function DesignConsoleClient({
  initial,
  onSave,
}: {
  initial: DesignConsoleConfig;
  onSave: (formData: FormData) => Promise<void>;
}) {
  const [tab, setTab] = useState<Tab>("Theme");
  const [config, setConfig] = useState<DesignConsoleConfig>(initial);
  const [search, setSearch] = useState("");
  const [presetName, setPresetName] = useState("");
  const [pending, startTransition] = useTransition();

  const iframePreview = useMemo(() => {
    const css = `:root{--bg:${config.theme.bg};--fg:${config.theme.text};--primary:${config.theme.primary};--surface:${config.theme.surface};}body{margin:0;padding:24px;background:hsl(var(--bg));color:hsl(var(--fg));font-family:${config.typography.fontSans},ui-sans-serif} .card{border:1px solid hsl(var(--primary)/0.3);background:hsl(var(--surface));border-radius:${config.layout.radiusMd}px;padding:16px} .btn{padding:10px 14px;border-radius:${config.layout.radiusMd}px;border:1px solid hsl(var(--primary));background:hsl(var(--primary));color:hsl(${config.theme.primaryForeground});}`;
    return `<style>${css}</style><div class='card'><h3>Preview card</h3><p>Live preview updates as you tweak settings.</p><button class='btn'>Primary CTA</button></div>`;
  }, [config]);

  function patch<K extends keyof DesignConsoleConfig>(key: K, value: DesignConsoleConfig[K]) {
    setConfig((prev) => ({ ...prev, [key]: value }));
  }

  function resetCurrentTab() {
    setConfig((prev) => ({ ...prev, [tab === "Store UX" ? "storeUx" : tab.toLowerCase() as keyof DesignConsoleConfig]: initial[tab === "Store UX" ? "storeUx" : tab.toLowerCase() as keyof DesignConsoleConfig] }));
  }

  function saveAsPreset() {
    const label = presetName.trim();
    if (!label) return;
    const id = label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || "custom";
    if (!config.presets.some((p) => p.id === id)) {
      patch("presets", [...config.presets, { id, name: label }]);
    }
    patch("activePresetId", id);
    setPresetName("");
  }

  function publish() {
    patch("publishedPresetId", config.activePresetId);
  }

  return (
    <form
      action={(formData) => {
        formData.set("configJson", JSON.stringify(config));
        startTransition(async () => {
          await onSave(formData);
        });
      }}
      className="space-y-4"
    >
      <div className="grid gap-2 md:grid-cols-[minmax(0,1fr)_auto_auto_auto_auto]">
        <select
          className="h-10 rounded-xl border border-white/10 bg-white/5 px-3 text-sm"
          value={config.activePresetId}
          onChange={(e) => patch("activePresetId", e.target.value)}
        >
          {config.presets.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
        <input value={presetName} onChange={(e) => setPresetName(e.target.value)} placeholder="Save as preset" className="h-10 rounded-xl border border-white/10 bg-white/5 px-3 text-sm" />
        <Button type="button" variant="subtle" onClick={saveAsPreset}>Save preset</Button>
        <Button type="button" variant="subtle" onClick={publish}>Publish</Button>
        <Button type="button" variant="subtle" onClick={resetCurrentTab}>Reset section</Button>
      </div>

      <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search settings (e.g. shadow, motion, header)" className="h-10 w-full rounded-xl border border-white/10 bg-white/5 px-3 text-sm" />

      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button key={t} type="button" onClick={() => setTab(t)} className={tab === t ? "rounded-xl border border-sky-300/30 bg-sky-300/10 px-3 py-2 text-sm text-sky-100" : "rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white/70"}>{t}</button>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_420px]">
        <div className="space-y-4 rounded-2xl border border-white/10 bg-black/20 p-4 text-sm text-white/80">
          {tab === "Theme" && (
            <div className="grid gap-3 md:grid-cols-2">
              <label>Primary<input className="mt-1 w-full rounded border border-white/10 bg-white/5 px-2 py-1" value={config.theme.primary} onChange={(e) => patch("theme", { ...config.theme, primary: e.target.value })} /></label>
              <label>Primary fg<input className="mt-1 w-full rounded border border-white/10 bg-white/5 px-2 py-1" value={config.theme.primaryForeground} onChange={(e) => patch("theme", { ...config.theme, primaryForeground: e.target.value })} /></label>
              <label>Background<input className="mt-1 w-full rounded border border-white/10 bg-white/5 px-2 py-1" value={config.theme.bg} onChange={(e) => patch("theme", { ...config.theme, bg: e.target.value })} /></label>
              <label>Surface<input className="mt-1 w-full rounded border border-white/10 bg-white/5 px-2 py-1" value={config.theme.surface} onChange={(e) => patch("theme", { ...config.theme, surface: e.target.value })} /></label>
              <details className="md:col-span-2 rounded-lg border border-white/10 p-2">
                <summary>Advanced</summary>
                <SearchableAdvanced search={search}><label className="mt-2 block">Hero gradient<input className="mt-1 w-full rounded border border-white/10 bg-white/5 px-2 py-1" value={config.theme.gradientHero} onChange={(e) => patch("theme", { ...config.theme, gradientHero: e.target.value })} /></label></SearchableAdvanced>
              </details>
            </div>
          )}

          {tab === "Typography" && <div className="grid gap-3 md:grid-cols-2"><label>Font<input className="mt-1 w-full rounded border border-white/10 bg-white/5 px-2 py-1" value={config.typography.fontSans} onChange={(e) => patch("typography", { ...config.typography, fontSans: e.target.value })} /></label><label>Base size<input className="mt-1 w-full rounded border border-white/10 bg-white/5 px-2 py-1" value={config.typography.baseFontSize} onChange={(e) => patch("typography", { ...config.typography, baseFontSize: e.target.value })} /></label></div>}
          {tab === "Layout" && <div className="grid gap-3 md:grid-cols-2"><label>Container<select className="mt-1 w-full rounded border border-white/10 bg-white/5 px-2 py-1" value={config.layout.containerWidth} onChange={(e) => patch("layout", { ...config.layout, containerWidth: e.target.value as any })}><option>lg</option><option>xl</option><option>2xl</option></select></label><label>Shadow strength<input type="number" className="mt-1 w-full rounded border border-white/10 bg-white/5 px-2 py-1" value={config.layout.shadowStrength} onChange={(e) => patch("layout", { ...config.layout, shadowStrength: Number(e.target.value) })} /></label></div>}
          {tab === "Components" && <div className="grid gap-3 md:grid-cols-2"><label>Button skin<select className="mt-1 w-full rounded border border-white/10 bg-white/5 px-2 py-1" value={config.components.buttonStyle} onChange={(e) => patch("components", { ...config.components, buttonStyle: e.target.value as any })}><option>solid</option><option>gradient</option><option>outline</option><option>glass</option></select></label><label>Card skin<select className="mt-1 w-full rounded border border-white/10 bg-white/5 px-2 py-1" value={config.components.cardStyle} onChange={(e) => patch("components", { ...config.components, cardStyle: e.target.value as any })}><option>flat</option><option>elevated</option><option>framed</option></select></label></div>}
          {tab === "Motion" && <div className="grid gap-3 md:grid-cols-2"><label>Speed<select className="mt-1 w-full rounded border border-white/10 bg-white/5 px-2 py-1" value={config.motion.speed} onChange={(e) => patch("motion", { ...config.motion, speed: e.target.value as any })}><option>150ms</option><option>190ms</option><option>220ms</option></select></label><label className="inline-flex items-center gap-2 pt-7"><input type="checkbox" checked={config.motion.reducedMotionForce} onChange={(e) => patch("motion", { ...config.motion, reducedMotionForce: e.target.checked })} />Force reduced motion</label></div>}
          {tab === "Store UX" && <div className="grid gap-3 md:grid-cols-2"><label>Header layout<select className="mt-1 w-full rounded border border-white/10 bg-white/5 px-2 py-1" value={config.storeUx.headerLayout} onChange={(e) => patch("storeUx", { ...config.storeUx, headerLayout: e.target.value as any })}><option>left</option><option>center</option><option>split</option><option>minimal</option></select></label><label>Sale mode<select className="mt-1 w-full rounded border border-white/10 bg-white/5 px-2 py-1" value={config.storeUx.salePriceMode} onChange={(e) => patch("storeUx", { ...config.storeUx, salePriceMode: e.target.value as any })}><option value="strike">strike</option><option value="badge">badge</option></select></label></div>}
        </div>

        <div className="space-y-2">
          <div className="text-xs text-white/60">Preview (iframe)</div>
          <iframe title="Design preview" className="h-[420px] w-full rounded-2xl border border-white/10 bg-black/30" srcDoc={iframePreview} />
        </div>
      </div>

      <input type="hidden" name="configJson" value={JSON.stringify(config)} />
      <div className="flex items-center gap-2">
        <Button type="submit" variant="subtle" disabled={pending}>{pending ? "Saving…" : "Save Design Console"}</Button>
        <span className="text-xs text-white/50">Published preset: {config.publishedPresetId}</span>
      </div>
    </form>
  );
}
