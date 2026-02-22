"use client";

import type { ReactNode } from "react";
import { SessionProvider } from "next-auth/react";
import { RouteLoaderProvider, RouteLoaderOverlay } from "@/components/route-loading";
import { ThemeProvider } from "@/components/theme-provider";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <SessionProvider>
      <ThemeProvider />
      <RouteLoaderProvider>
        <RouteLoaderOverlay />
        {children}
      </RouteLoaderProvider>
    </SessionProvider>
  );
}
