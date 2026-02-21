"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

export function ServerBar({
  label,
  ip,
  copyLabel,
  discordUrl,
  discordLabel,
  howToJoinUrl,
  howToJoinLabel,
  className,
}: {
  label: string;
  ip: string;
  copyLabel: string;
  discordUrl?: string;
  discordLabel?: string;
  howToJoinUrl?: string;
  howToJoinLabel?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(ip);
      setCopied(true);
      toast.success("Copied", { description: ip });
      window.setTimeout(() => setCopied(false), 1200);
    } catch {
      toast.error("Copy failed");
    }
  }

  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-3 py-2 text-sm">
        <span className="text-white/55">{label}</span>
        <code className="font-mono text-white/90">{ip}</code>
        <button
          type="button"
          onClick={copy}
          className="rounded-xl border border-white/10 bg-black/20 px-2 py-1 text-[11px] text-white/80 hover:bg-white/10 hover:text-white"
        >
          {copied ? "Copied" : copyLabel}
        </button>
      </div>

      {howToJoinUrl ? (
        <a
          href={howToJoinUrl}
          target="_blank"
          rel="noreferrer"
          className="rounded-2xl border border-white/10 bg-black/10 px-3 py-2 text-sm text-white/75 hover:bg-white/5 hover:text-white"
        >
          {howToJoinLabel || "How to Join"}
        </a>
      ) : null}

      {discordUrl ? (
        <a href={discordUrl} target="_blank" rel="noreferrer">
          <Button className="h-10">{discordLabel || "Join Discord"}</Button>
        </a>
      ) : null}
    </div>
  );
}
