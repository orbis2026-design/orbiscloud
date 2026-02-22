"use client";

import type { ReactNode } from "react";
import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";

type RouteLoaderCtx = {
  loading: boolean;
  setLoading: (v: boolean) => void;
};

const Ctx = createContext<RouteLoaderCtx | null>(null);

export function RouteLoaderProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(false);
  const pathname = usePathname();

  // When the route actually changes, drop the overlay.
  useEffect(() => {
    setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  const value = useMemo(() => ({ loading, setLoading }), [loading]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useRouteLoader() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useRouteLoader must be used within RouteLoaderProvider");
  return v;
}

export function RouteLoaderOverlay() {
  const { loading } = useRouteLoader();
  if (!loading) return null;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/80 backdrop-blur-sm">
      <div className="flex flex-col items-center gap-3">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-white/30 border-t-white/90" />
        <div className="text-sm text-white/70">Loading…</div>
      </div>
    </div>
  );
}