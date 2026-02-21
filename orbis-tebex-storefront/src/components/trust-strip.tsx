import { cn } from "@/lib/cn";

export function TrustStrip({
  items,
  compact,
}: {
  items: string[];
  compact?: boolean;
}) {
  if (!items?.length) return null;

  return (
    <div className={cn("flex flex-wrap gap-2", compact ? "text-xs" : "text-sm")}
    >
      {items.map((t) => (
        <span
          key={t}
          className={cn(
            "inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-white/75"
          )}
        >
          <span className="text-white/70">✓</span>
          <span>{t}</span>
        </span>
      ))}
    </div>
  );
}
