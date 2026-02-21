"use client";

import { SessionProvider } from "next-auth/react";
import { RouteLoadingProvider } from "@/components/route-loading";
import { AnalyticsProvider } from "@/components/analytics";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <AnalyticsProvider>
        <RouteLoadingProvider>{children}</RouteLoadingProvider>
      </AnalyticsProvider>
    </SessionProvider>
  );
}
