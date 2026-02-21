import { BRAND } from "@/lib/brand";

export function GradientText({ children }: { children: React.ReactNode }) {
  return (
    <span
      style={{ backgroundImage: `linear-gradient(90deg, ${BRAND.gradient[0]}, ${BRAND.gradient[1]})` }}
      className="bg-clip-text text-transparent"
    >
      {children}
    </span>
  );
}
