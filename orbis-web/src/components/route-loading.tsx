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
  const [armedAt, setArmedAt] = useState<number | null>(null);
  const pathname = usePathname();

  // When the route changes, hide shortly after so transitions feel smooth.
  useEffect(() => {
    if (!loading) return;
    const t = window.setTimeout(() => {
      setArmedAt(null);
      setLoading(false);
    }, 220);
    return () => window.clearTimeout(t);
  }, [pathname, loading]);

  // Failsafe: never leave overlay stuck if pathname doesn't change.
  useEffect(() => {
    if (!loading) return;
    const t = window.setTimeout(() => {
      setArmedAt(null);
      setLoading(false);
    }, 1200);
    return () => window.clearTimeout(t);
  }, [loading]);

  const value = useMemo(
    () => ({
      loading,
      setLoading: (v: boolean) => {
        setLoading(v);
        setArmedAt(v ? Date.now() : null);
      },
    }),
    [loading],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useRouteLoader() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useRouteLoader must be used within RouteLoaderProvider");
  return v;
}

export function RouteLoaderOverlay() {
  const { loading } = useRouteLoader();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!loading) {
      setVisible(false);
      return;
    }

    const t = window.setTimeout(() => setVisible(true), 120);
    return () => window.clearTimeout(t);
  }, [loading]);
  if (!visible || !loading) return null;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/80 backdrop-blur-sm">
      <div className="flex flex-col items-center gap-3">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-white/30 border-t-white/90" />
        <div className="text-sm text-white/70">Loading…</div>
      </div>
    </div>
  );
}
