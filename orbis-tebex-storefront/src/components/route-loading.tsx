"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

/**
 * Simple route-transition overlay.
 * Uses a short delay so quick navigations don't flash, and a failsafe
 * timer so same-route clicks never keep the overlay open forever.
 */
export function RouteLoadingOverlay({
  logoUrl,
  label,
}: {
  logoUrl?: string;
  label?: string;
} = {}) {
  const pathname = usePathname();
  const [isLoading, setIsLoading] = useState(false);
  const [armedAt, setArmedAt] = useState<number | null>(null);

  // Provide a global setter so links can arm the overlay without pulling in state.
  useEffect(() => {
    (window as any).__orbisRouteLoading = (v: boolean) => {
      if (v) {
        setArmedAt(Date.now());
        setIsLoading(true);
      } else {
        setArmedAt(null);
        setIsLoading(false);
      }
    };
    return () => {
      delete (window as any).__orbisRouteLoading;
    };
  }, []);

  // When the route actually changes, end the overlay after a short grace period.
  useEffect(() => {
    if (!isLoading) return;
    const t = window.setTimeout(() => {
      setArmedAt(null);
      setIsLoading(false);
    }, 240);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  // Failsafe: if a navigation does not trigger a pathname change (same-route clicks),
  // never keep the overlay up forever.
  useEffect(() => {
    if (!isLoading) return;
    const t = window.setTimeout(() => {
      setArmedAt(null);
      setIsLoading(false);
    }, 1200);
    return () => window.clearTimeout(t);
  }, [isLoading]);

  const visible = useMemo(() => {
    if (!isLoading) return false;
    if (!armedAt) return false;
    // delay to avoid flashes on instant navigations
    return Date.now() - armedAt > 120;
  }, [isLoading, armedAt]);

  if (!visible) return null;

  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-black/50 backdrop-blur-sm">
      <div className="flex flex-col items-center gap-3 rounded-3xl border border-white/10 bg-card px-8 py-7 shadow-soft">
        {logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logoUrl} alt="" className="h-12 w-12 rounded-2xl border border-white/10 object-cover" />
        ) : (
          <div className="h-12 w-12 animate-spin rounded-full border-2 border-white/20 border-t-white/70" />
        )}
        <div className="text-sm font-semibold text-white/85">{label ?? "Loading…"}</div>
        <div className="text-xs text-white/55">Hold tight. This usually takes a blink.</div>
      </div>
    </div>
  );
}

export function RouteLoaderLink({
  href,
  children,
  className,
  onClick,
  ...rest
}: React.ComponentProps<typeof Link>) {
  return (
    <Link
      href={href}
      className={className}
      onClick={(e) => {
        try {
          (window as any).__orbisRouteLoading?.(true);
        } catch {}
        onClick?.(e);
      }}
      {...rest}
    >
      {children}
    </Link>
  );
}

/**
 * Small hook for imperatively arming/disarming the route loader.
 * Useful when you call router.push() programmatically (no <Link> click).
 */
export function useRouteLoader() {
  const startLoading = useCallback(() => {
    try {
      (window as any).__orbisRouteLoading?.(true);
    } catch {}
  }, []);

  const stopLoading = useCallback(() => {
    try {
      (window as any).__orbisRouteLoading?.(false);
    } catch {}
  }, []);

  return { startLoading, stopLoading };
}

/**
 * App-level provider that mounts the loading overlay once.
 * This keeps all route-loading behavior encapsulated in one place.
 */
export function RouteLoadingProvider({
  children,
  logoUrl,
  label,
}: {
  children: React.ReactNode;
  logoUrl?: string;
  label?: string;
}) {
  return (
    <>
      {children}
      <RouteLoadingOverlay logoUrl={logoUrl} label={label} />
    </>
  );
}
