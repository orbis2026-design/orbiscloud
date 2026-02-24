"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ProductPanelConfig } from "@/lib/blocks";

export function ProductPanelManager({
  value,
  onChange,
  tebexPackages,
}: {
  value: ProductPanelConfig[];
  onChange: (next: ProductPanelConfig[]) => void;
  tebexPackages: Array<{ key: string; title: string }>;
}) {
  function patch(index: number, next: ProductPanelConfig) {
    onChange(value.map((v, i) => (i === index ? next : v)));
  }

  return (
    <div className="space-y-2">
      {value.map((panel, idx) => (
        <div key={`${panel.packageKey}-${idx}`} className="grid gap-2 rounded-xl border border-white/10 bg-white/5 p-3 md:grid-cols-2">
          <select
            className="h-10 rounded-xl border border-white/10 bg-white/5 px-3 text-sm text-white"
            value={panel.packageKey}
            onChange={(e) => patch(idx, { ...panel, packageKey: e.target.value })}
          >
            {tebexPackages.map((pkg) => (
              <option key={pkg.key} value={pkg.key}>{pkg.title} ({pkg.key})</option>
            ))}
          </select>
          <Input value={panel.imageUrl ?? ""} placeholder="Image URL" onChange={(e) => patch(idx, { ...panel, imageUrl: e.target.value || undefined })} />
          <Input value={panel.badges.join(", ")} placeholder="badges comma-separated" onChange={(e) => patch(idx, { ...panel, badges: e.target.value.split(",").map((x) => x.trim()).filter(Boolean) })} />
          <Input type="number" min={0} value={String(panel.order)} onChange={(e) => patch(idx, { ...panel, order: Number(e.target.value || 0) })} />
          <label className="text-xs text-white/80 inline-flex items-center gap-2 md:col-span-2">
            <input type="checkbox" checked={panel.bestValue} onChange={(e) => patch(idx, { ...panel, bestValue: e.target.checked })} />
            Best value
          </label>
          <div className="md:col-span-2">
            <Button type="button" size="sm" variant="subtle" onClick={() => onChange(value.filter((_, i) => i !== idx))}>Remove panel</Button>
          </div>
        </div>
      ))}
      <Button
        type="button"
        variant="subtle"
        size="sm"
        onClick={() => onChange([...value, { packageKey: tebexPackages[0]?.key ?? "", badges: [], bestValue: false, order: value.length }])}
      >
        Add product panel
      </Button>
    </div>
  );
}
