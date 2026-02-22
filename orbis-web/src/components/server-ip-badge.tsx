"use client";

import { useState } from "react";

export function ServerIpBadge({ ip, label = "Server" }: { ip: string; label?: string }) {
  const [copied, setCopied] = useState(false);

  async function copyIp() {
    try {
      await navigator.clipboard.writeText(ip);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1200);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="hidden lg:flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white/85">
      <span className="text-white/55">{label}</span>
      <code className="font-mono text-white/90">{ip}</code>
      <button
        type="button"
        onClick={copyIp}
        className="rounded-lg border border-white/10 bg-black/20 px-2 py-1 text-[11px] text-white/80 hover:bg-white/10"
      >
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}
