"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { DesignConsoleConfig } from "@/lib/design-console";

const tabs = ["Theme", "Style", "Typography", "Layout", "Motion", "Store UX", "Presets", "Preview", "Guardrails"] as const;

type Tab = (typeof tabs)[number];

export function DesignConsoleClient({
  initial,
  onSave,
}: {
  initial: DesignConsoleConfig;
  onSave: (formData: FormData) => Promise<void>;
}) {
  const [tab, setTab] = useState<Tab>("Theme");
  const [config, setConfig] = useState<DesignConsoleConfig>(initial);

  function set<K extends keyof DesignConsoleConfig>(key: K, value: DesignConsoleConfig[K]) {
    setConfig((prev) => ({ ...prev, [key]: value }));
  }

  return (
    <form
      action={(formData) => {
        formData.set("configJson", JSON.stringify(config));
        return onSave(formData);
      }}
      className="space-y-4"
    >
      <input type="hidden" name="configJson" value={JSON.stringify(config)} />

      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={
              tab === t
                ? "rounded-xl border border-sky-300/30 bg-sky-300/10 px-3 py-2 text-sm text-sky-100"
                : "rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white/70 hover:bg-white/10"
            }
          >
            {t}
          </button>
        ))}
      </div>

      <div className="rounded-2xl border border-white/10 bg-black/20 p-4 text-sm text-white/80">
        {tab === "Theme" ? (
          <div className="grid gap-3 md:grid-cols-3">
            <label>Primary<input className="mt-1 w-full rounded border border-white/10 bg-white/5 px-2 py-1" value={config.theme.primary} onChange={(e) => set("theme", { ...config.theme, primary: e.target.value })} /></label>
            <label>Secondary<input className="mt-1 w-full rounded border border-white/10 bg-white/5 px-2 py-1" value={config.theme.secondary} onChange={(e) => set("theme", { ...config.theme, secondary: e.target.value })} /></label>
            <label>Accent<input className="mt-1 w-full rounded border border-white/10 bg-white/5 px-2 py-1" value={config.theme.accent} onChange={(e) => set("theme", { ...config.theme, accent: e.target.value })} /></label>
            <label className="md:col-span-3">Hero gradient<input className="mt-1 w-full rounded border border-white/10 bg-white/5 px-2 py-1" value={config.theme.gradientHero} onChange={(e) => set("theme", { ...config.theme, gradientHero: e.target.value })} /></label>
          </div>
        ) : null}

        {tab === "Style" ? (
          <div className="grid gap-3 md:grid-cols-3">
            <label>Radius scale<input type="number" className="mt-1 w-full rounded border border-white/10 bg-white/5 px-2 py-1" value={config.style.radiusScale} onChange={(e) => set("style", { ...config.style, radiusScale: Number(e.target.value || 12) })} /></label>
            <label>Border thickness<input type="number" className="mt-1 w-full rounded border border-white/10 bg-white/5 px-2 py-1" value={config.style.borderThickness} onChange={(e) => set("style", { ...config.style, borderThickness: Number(e.target.value || 1) })} /></label>
            <label>Shadow intensity<input type="number" className="mt-1 w-full rounded border border-white/10 bg-white/5 px-2 py-1" value={config.style.shadowIntensity} onChange={(e) => set("style", { ...config.style, shadowIntensity: Number(e.target.value || 3) })} /></label>
          </div>
        ) : null}

        {tab === "Typography" ? (
          <div className="grid gap-3 md:grid-cols-3">
            <label>Heading font<input className="mt-1 w-full rounded border border-white/10 bg-white/5 px-2 py-1" value={config.typography.headingFont} onChange={(e) => set("typography", { ...config.typography, headingFont: e.target.value })} /></label>
            <label>Body font<input className="mt-1 w-full rounded border border-white/10 bg-white/5 px-2 py-1" value={config.typography.bodyFont} onChange={(e) => set("typography", { ...config.typography, bodyFont: e.target.value })} /></label>
            <label>Mono font<input className="mt-1 w-full rounded border border-white/10 bg-white/5 px-2 py-1" value={config.typography.monoFont} onChange={(e) => set("typography", { ...config.typography, monoFont: e.target.value })} /></label>
          </div>
        ) : null}

        {tab === "Layout" ? (
          <div className="grid gap-3 md:grid-cols-3">
            <label>Base grid<select className="mt-1 w-full rounded border border-white/10 bg-white/5 px-2 py-1" value={config.layout.baseGrid} onChange={(e) => set("layout", { ...config.layout, baseGrid: Number(e.target.value) as 4 | 6 | 8 })}><option value={4}>4</option><option value={6}>6</option><option value={8}>8</option></select></label>
            <label>Container<select className="mt-1 w-full rounded border border-white/10 bg-white/5 px-2 py-1" value={config.layout.containerWidth} onChange={(e) => set("layout", { ...config.layout, containerWidth: e.target.value as any })}><option value="lg">lg</option><option value="xl">xl</option><option value="2xl">2xl</option></select></label>
            <label>Section padding<select className="mt-1 w-full rounded border border-white/10 bg-white/5 px-2 py-1" value={config.layout.sectionPadding} onChange={(e) => set("layout", { ...config.layout, sectionPadding: e.target.value as any })}><option value="tight">tight</option><option value="normal">normal</option><option value="hero">hero</option></select></label>
          </div>
        ) : null}

        {tab === "Motion" ? (
          <div className="grid gap-3 md:grid-cols-3">
            <label>Speed<select className="mt-1 w-full rounded border border-white/10 bg-white/5 px-2 py-1" value={config.motion.speed} onChange={(e) => set("motion", { ...config.motion, speed: e.target.value as any })}><option value="150ms">150ms</option><option value="190ms">190ms</option><option value="220ms">220ms</option></select></label>
            <label>Easing<select className="mt-1 w-full rounded border border-white/10 bg-white/5 px-2 py-1" value={config.motion.easing} onChange={(e) => set("motion", { ...config.motion, easing: e.target.value as any })}><option value="standard">standard</option><option value="overshoot">overshoot</option><option value="subtle">subtle</option></select></label>
            <label className="inline-flex items-center gap-2 pt-7"><input type="checkbox" checked={config.motion.bestValueShimmer} onChange={(e) => set("motion", { ...config.motion, bestValueShimmer: e.target.checked })} />Best-value shimmer</label>
          </div>
        ) : null}

        {tab === "Store UX" ? (
          <div className="grid gap-3 md:grid-cols-3">
            <label>Header layout<select className="mt-1 w-full rounded border border-white/10 bg-white/5 px-2 py-1" value={config.storeUx.headerLayout} onChange={(e) => set("storeUx", { ...config.storeUx, headerLayout: e.target.value as any })}><option value="left">left</option><option value="center">center</option><option value="split">split</option><option value="minimal">minimal</option></select></label>
            <label>Primary button<select className="mt-1 w-full rounded border border-white/10 bg-white/5 px-2 py-1" value={config.storeUx.primaryButtonStyle} onChange={(e) => set("storeUx", { ...config.storeUx, primaryButtonStyle: e.target.value as any })}><option value="solid">solid</option><option value="gradient">gradient</option><option value="outline">outline</option><option value="glass">glass</option></select></label>
            <label>Promo template<select className="mt-1 w-full rounded border border-white/10 bg-white/5 px-2 py-1" value={config.storeUx.promoTemplate} onChange={(e) => set("storeUx", { ...config.storeUx, promoTemplate: e.target.value as any })}><option value="sale">sale</option><option value="new">new</option><option value="limited">limited</option></select></label>
          </div>
        ) : null}

        {tab === "Presets" ? (
          <div className="grid gap-3 md:grid-cols-2">
            <label>Active preset<select className="mt-1 w-full rounded border border-white/10 bg-white/5 px-2 py-1" value={config.presets.activePreset} onChange={(e) => set("presets", { ...config.presets, activePreset: e.target.value })}>{config.presets.available.map((x) => <option key={x} value={x}>{x}</option>)}</select></label>
            <label>Preset list<input className="mt-1 w-full rounded border border-white/10 bg-white/5 px-2 py-1" value={config.presets.available.join(", ")} onChange={(e) => set("presets", { ...config.presets, available: e.target.value.split(",").map((x) => x.trim()).filter(Boolean) })} /></label>
          </div>
        ) : null}

        {tab === "Preview" ? (
          <div className="grid gap-3 md:grid-cols-2">
            <label>Device<select className="mt-1 w-full rounded border border-white/10 bg-white/5 px-2 py-1" value={config.preview.device} onChange={(e) => set("preview", { ...config.preview, device: e.target.value as any })}><option value="desktop">desktop</option><option value="mobile">mobile</option></select></label>
            <label className="inline-flex items-center gap-2 pt-7"><input type="checkbox" checked={config.preview.reducedMotion} onChange={(e) => set("preview", { ...config.preview, reducedMotion: e.target.checked })} />Reduced motion preview</label>
          </div>
        ) : null}

        {tab === "Guardrails" ? (
          <div className="grid gap-3 md:grid-cols-3">
            <label className="inline-flex items-center gap-2"><input type="checkbox" checked={config.guardrails.contrastAA} onChange={(e) => set("guardrails", { ...config.guardrails, contrastAA: e.target.checked })} />AA contrast check</label>
            <label className="inline-flex items-center gap-2"><input type="checkbox" checked={config.guardrails.tapTargetCheck} onChange={(e) => set("guardrails", { ...config.guardrails, tapTargetCheck: e.target.checked })} />Tap target check</label>
            <label className="inline-flex items-center gap-2"><input type="checkbox" checked={config.guardrails.busyUiWarnings} onChange={(e) => set("guardrails", { ...config.guardrails, busyUiWarnings: e.target.checked })} />Busy UI warnings</label>
          </div>
        ) : null}
      </div>

      <div className="flex gap-2">
        <Button type="submit" variant="subtle">Save Design Console</Button>
      </div>
    </form>
  );
}
