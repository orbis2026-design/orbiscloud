"use client";

import { Toaster } from "sonner";

export function AppToaster() {
  return (
    <Toaster
      position="top-right"
      toastOptions={{
        className:
          "rounded-2xl border border-white/10 bg-black/60 text-white backdrop-blur " +
          "shadow-soft",
      }}
    />
  );
}
