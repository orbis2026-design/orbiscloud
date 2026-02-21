"use client";

import { useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/cn";

export type ShopTab = {
  id: string;
  label: string;
};

export function ShopSectionTabs({ tabs }: { tabs: ShopTab[] }) {
  const [active, setActive] = useState<string>(tabs[0]?.id ?? "");

  const ids = useMemo(() => tabs.map((t) => t.id).filter(Boolean), [tabs]);

  useEffect(() => {
    if (!ids.length) return;

    const els = ids
      .map((id) => document.getElementById(id))
      .filter(Boolean) as HTMLElement[];
    if (!els.length) return;

    const obs = new IntersectionObserver(
      (entries) => {
        // Pick the most-visible section.
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => (b.intersectionRatio ?? 0) - (a.intersectionRatio ?? 0));
        if (!visible.length) return;
        const id = (visible[0].target as HTMLElement).id;
        if (id) setActive(id);
      },
      {
        root: null,
        // Offset for sticky header + tabs.
        rootMargin: "-120px 0px -60% 0px",
        threshold: [0.1, 0.2, 0.3, 0.4, 0.5],
      }
    );

    for (const el of els) obs.observe(el);
    return () => obs.disconnect();
  }, [ids]);

  function scrollTo(id: string) {
    const el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "start" });
    setActive(id);
  }

  if (!tabs.length) return null;

  return (
    <div className="sticky top-[72px] z-10">
      <div className="rounded-3xl border border-white/10 bg-bg/70 px-2 py-2 backdrop-blur">
        <div className="flex gap-2 overflow-x-auto px-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => scrollTo(t.id)}
              className={cn(
                "whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold transition",
                active === t.id
                  ? "border-white/20 bg-white/10 text-white"
                  : "border-white/10 bg-black/10 text-white/70 hover:text-white"
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
