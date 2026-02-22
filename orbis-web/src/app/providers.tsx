"use client";

import type { ReactNode } from "react";
import { SessionProvider } from "next-auth/react";
import { RouteLoaderProvider, RouteLoaderOverlay } from "@/components/route-loading";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <SessionProvider>
      <RouteLoaderProvider>
        <RouteLoaderOverlay />
        {children}
      </RouteLoaderProvider>
    </SessionProvider>
  );
}