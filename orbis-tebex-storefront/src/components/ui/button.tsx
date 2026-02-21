import { cn } from "@/lib/cn";

export function Button({
  className,
  variant = "default",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "default" | "ghost" | "subtle" }) {
  const base =
    "inline-flex items-center justify-center rounded-2xl px-4 py-2 text-sm font-medium transition " +
    "focus:outline-none focus:ring-2 focus:ring-white/20 disabled:opacity-50 disabled:pointer-events-none";

  const styles =
    variant === "ghost"
      ? "border border-white/10 bg-transparent text-white/80 hover:bg-white/5 hover:text-white"
      : variant === "subtle"
        ? "border border-white/10 bg-white/5 text-white/80 hover:bg-white/10 hover:text-white"
        : "border border-white/10 bg-gradient-to-r from-sky-400 to-blue-400 text-black shadow-soft hover:brightness-110";

  return <button className={cn(base, styles, className)} {...props} />;
}
