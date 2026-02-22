import type { ReactNode } from "react";
import * as React from "react";
import { cn } from "@/lib/ui";

export function Badge({
  className,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & { children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border border-white/10 bg-white/5 px-2 py-1 text-xs text-white/75",
        className,
      )}
      {...props}
    />
  );
}