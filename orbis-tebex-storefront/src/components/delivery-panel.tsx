"use client";

import type { SiteConfig } from "@/lib/site-config";

export function DeliveryPanel({ cfg, compact }: { cfg: SiteConfig | null; compact?: boolean }) {
  const delivery = (cfg as any)?.shop?.delivery ?? {};
  const title = typeof delivery.title === "string" ? delivery.title : "How delivery works";
  const steps = Array.isArray(delivery.steps) ? delivery.steps.map(String).filter(Boolean) : [];
  const note = typeof delivery.note === "string" ? delivery.note : "";

  const support = (cfg as any)?.support ?? {};
  const header = (cfg as any)?.header ?? {};

  const ticketUrl =
    (typeof support.ticketUrl === "string" && support.ticketUrl) ||
    (typeof header.discordUrl === "string" && header.discordUrl) ||
    "";
  const ticketLabel = typeof support.ticketLabel === "string" ? support.ticketLabel : "Open a support ticket";

  if (!steps.length && !note) return null;

  return (
    <div className={"rounded-3xl border border-white/10 bg-black/15 " + (compact ? "p-4" : "p-5")}
    >
      <div className="text-xs font-semibold uppercase tracking-wide text-white/60">{title}</div>
      {steps.length ? (
        <ol className="mt-3 space-y-2 text-sm text-white/70">
          {steps.slice(0, 5).map((s: string, idx: number) => (
            <li key={idx} className="flex gap-3">
              <span className="mt-[2px] inline-flex h-5 w-5 flex-none items-center justify-center rounded-full border border-white/10 bg-white/5 text-[11px] text-white/70">
                {idx + 1}
              </span>
              <span>{s}</span>
            </li>
          ))}
        </ol>
      ) : null}

      {note ? <div className="mt-3 text-xs text-white/55">{note}</div> : null}

      {ticketUrl ? (
        <div className="mt-4">
          <a
            href={ticketUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-9 items-center rounded-full border border-white/10 bg-white/10 px-4 text-sm font-semibold text-white/90 hover:bg-white/15"
          >
            {ticketLabel}
          </a>
        </div>
      ) : null}
    </div>
  );
}
