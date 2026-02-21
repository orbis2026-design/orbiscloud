"use client";

import { SessionProvider } from "next-auth/react";
import { RouteLoadingProvider } from "@/components/route-loading";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <RouteLoadingProvider>{children}</RouteLoadingProvider>
    </SessionProvider>
  );
}
