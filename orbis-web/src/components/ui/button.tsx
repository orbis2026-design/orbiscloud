import * as React from "react";
import { cn } from "@/lib/ui";

type Variant = "default" | "ghost" | "subtle";
type Size = "sm" | "md" | "lg";

export type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
};

const variantCls: Record<Variant, string> = {
  default: "bg-white text-slate-900 hover:bg-white/90",
  ghost: "bg-transparent hover:bg-white/10 text-white",
  subtle: "bg-white/5 hover:bg-white/10 text-white border border-white/10",
};

const sizeCls: Record<Size, string> = {
  sm: "h-8 px-3 text-sm",
  md: "h-10 px-4 text-sm",
  lg: "h-11 px-5 text-base",
};

export function Button({ className, variant = "default", size = "md", ...props }: ButtonProps) {
  return (
    <button
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-[transform,background-color,color,box-shadow] duration-[var(--motion-base)] ease-[var(--motion-ease)] hover:-translate-y-px active:translate-y-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:pointer-events-none disabled:opacity-50",
        variantCls[variant],
        sizeCls[size],
        className,
      )}
      {...props}
    />
  );
}
