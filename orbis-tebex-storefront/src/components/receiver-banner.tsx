"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { RouteLoaderLink } from "@/components/route-loading";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { getIdentity, type OrbisIdentity } from "@/lib/identity";

export function ReceiverBanner({ compact }: { compact?: boolean } = {}) {
  const pathname = usePathname();
  const [id, setId] = useState<OrbisIdentity | null>(null);

  useEffect(() => {
    setId(getIdentity());
    const onStorage = () => setId(getIdentity());
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const next = encodeURIComponent(pathname || "/");
  const linkHref = `/link?next=${next}`;

  return (
    <div
      className={cn(
        "rounded-3xl border border-white/10 bg-card shadow-soft",
        compact ? "p-4" : "p-5"
      )}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="text-xs font-semibold uppercase tracking-wide text-white/55">Receiver</div>
          {id ? (
            <div className="mt-1">
              <div className="truncate text-sm font-semibold text-white/90">{id.ign}</div>
              <div className="mt-0.5 truncate text-xs text-white/55">{id.uuid}</div>
            </div>
          ) : (
            <div className="mt-1 text-sm text-white/70">
              No receiver selected. Pick your linked Minecraft account before buying.
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          {id ? (
            <RouteLoaderLink
              href={linkHref}
              className="inline-flex h-10 items-center rounded-full border border-white/10 bg-black/10 px-4 text-sm font-semibold text-white/85 hover:text-white hover:border-white/15"
            >
              Change
            </RouteLoaderLink>
          ) : (
            <RouteLoaderLink href={linkHref}>
              <Button>Link account</Button>
            </RouteLoaderLink>
          )}
        </div>
      </div>
    </div>
  );
}
