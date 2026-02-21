import { cn } from "@/lib/cn";

export type ButtonVariant = "default" | "ghost" | "subtle" | "secondary" | "outline";
export type ButtonSize = "sm" | "md" | "lg";

export function Button({
  className,
  variant = "default",
  size = "md",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
}) {
  const base =
    "inline-flex items-center justify-center rounded-2xl font-medium transition " +
    "focus:outline-none focus:ring-2 focus:ring-white/20 disabled:opacity-50 disabled:pointer-events-none";

  const sizes =
    size === "sm"
      ? "px-3 py-1.5 text-xs"
      : size === "lg"
        ? "px-5 py-2.5 text-base"
        : "px-4 py-2 text-sm";

  const styles =
    variant === "ghost"
      ? "border border-white/10 bg-transparent text-white/80 hover:bg-white/5 hover:text-white"
      : variant === "subtle"
        ? "border border-white/10 bg-white/5 text-white/80 hover:bg-white/10 hover:text-white"
        : variant === "secondary"
          ? "border border-white/10 bg-white/10 text-white/90 hover:bg-white/15"
          : variant === "outline"
            ? "border border-white/25 bg-transparent text-white/90 hover:bg-white/5"
        : "border border-white/10 bg-gradient-to-r from-sky-400 to-blue-400 text-black shadow-soft hover:brightness-110";

  return <button className={cn(base, sizes, styles, className)} {...props} />;
}
