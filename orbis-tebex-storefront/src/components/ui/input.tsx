import { cn } from "@/lib/cn";

export function Input({ className, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "h-10 w-full rounded-2xl border border-white/10 bg-black/20 px-3 text-sm text-white " +
          "placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-white/15",
        className
      )}
      {...props}
    />
  );
}
