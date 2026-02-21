import { RANKS, type RankKey } from "@/lib/brand";

export function RankCard({
  rank,
  title,
  subtitle,
  children,
  actions,
}: {
  rank: RankKey;
  title?: string;
  subtitle?: string;
  children?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  const r = RANKS[rank];
  return (
    <div className="rounded-3xl p-[1px]" style={{ background: `linear-gradient(90deg, ${r.from}, ${r.to})` }}>
      <div className="rounded-3xl border border-white/10 bg-card p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-lg font-semibold">{title ?? r.label}</div>
            {subtitle ? <div className="mt-1 text-sm text-white/70">{subtitle}</div> : null}
          </div>
          <span
            className="select-none rounded-full border border-white/10 px-3 py-1 text-xs text-white/80"
            style={{ background: `linear-gradient(90deg, ${r.from}33, ${r.to}33)` }}
          >
            {r.label}
          </span>
        </div>

        {children ? <div className="mt-4 text-sm text-white/70">{children}</div> : null}

        {actions ? <div className="mt-5 flex flex-wrap gap-3">{actions}</div> : null}
      </div>
    </div>
  );
}
