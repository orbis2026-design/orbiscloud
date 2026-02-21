"use client";

import Link, { type LinkProps } from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import React, { createContext, useContext, useEffect, useMemo, useState } from "react";

type RouteLoaderCtx = {
  isLoading: boolean;
  startLoading: () => void;
  stopLoading: () => void;
};

const Ctx = createContext<RouteLoaderCtx | null>(null);

export function RouteLoadingProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [isLoading, setIsLoading] = useState(false);
  const [armedAt, setArmedAt] = useState<number | null>(null);

  const value = useMemo<RouteLoaderCtx>(() => {
    return {
      isLoading,
      startLoading: () => {
        setArmedAt(Date.now());
        setIsLoading(true);
      },
      stopLoading: () => {
        setArmedAt(null);
        setIsLoading(false);
      },
    };
  }, [isLoading]);

  // When the route actually changes, end the overlay after a short grace period.
  useEffect(() => {
    if (!isLoading) return;
    const minMs = 250;
    const started = armedAt ?? Date.now();
    const elapsed = Date.now() - started;
    const wait = Math.max(0, minMs - elapsed);

    const t = window.setTimeout(() => {
      setArmedAt(null);
      setIsLoading(false);
    }, wait);

    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, searchParams]);

  return (
    <Ctx.Provider value={value}>
      {children}
      <RouteLoadingOverlay show={isLoading} />
    </Ctx.Provider>
  );
}

export function useRouteLoader(): RouteLoaderCtx {
  const v = useContext(Ctx);
  if (!v) {
    // If someone forgets to wrap Providers, fail soft instead of exploding the app.
    return {
      isLoading: false,
      startLoading: () => {},
      stopLoading: () => {},
    };
  }
  return v;
}

export function RouteLoaderLink(
  props: LinkProps & React.AnchorHTMLAttributes<HTMLAnchorElement> & { className?: string }
) {
  const { startLoading } = useRouteLoader();
  const { onClick, ...rest } = props;

  return (
    <Link
      {...rest}
      onClick={(e) => {
        onClick?.(e);
        if (!e.defaultPrevented) startLoading();
      }}
    />
  );
}

function RouteLoadingOverlay({ show }: { show: boolean }) {
  if (!show) return null;

  return (
    <div
      aria-label="Loading"
      className="fixed inset-0 z-[60] grid place-items-center bg-bg/70 backdrop-blur-sm"
    >
      <div className="flex flex-col items-center gap-3 rounded-3xl border border-white/10 bg-card/80 px-6 py-5 shadow-soft">
        <img
          src="/ui/transition.svg"
          alt="Loading"
          className="h-10 w-10 animate-spin opacity-90"
        />
        <div className="text-sm text-white/75">Loading…</div>
      </div>
    </div>
  );
}
