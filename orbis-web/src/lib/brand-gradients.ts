const DEFAULT_BRAND_GRADIENTS = [
  ["#00F5FF", "#6A00FF", "#FF2AD4"],
  ["#00FFA3", "#00C2FF", "#7C3AED"],
  ["#FF7A00", "#FF00C3", "#7B61FF"],
  ["#00FFD1", "#00B8FF", "#FF3EF5"],
] as const;

export function getBrandGradients(theme: Record<string, unknown> | null | undefined): string[][] {
  const fromTheme = (theme?.brandGradients ?? theme?.identityGradients) as unknown;
  if (Array.isArray(fromTheme)) {
    const cleaned = fromTheme
      .map((entry) => (Array.isArray(entry) ? entry.map((x) => String(x).trim()).filter(Boolean) : []))
      .filter((entry) => entry.length >= 2);

    if (cleaned.length) return cleaned;
  }

  return DEFAULT_BRAND_GRADIENTS.map((gradient) => [...gradient]);
}

export function pickRandomGradient(theme: Record<string, unknown> | null | undefined): string[] {
  const gradients = getBrandGradients(theme);
  return gradients[Math.floor(Math.random() * gradients.length)] ?? gradients[0] ?? ["#38bdf8", "#60a5fa"];
}

export const RARITY_NEON_GRADIENTS: Record<string, string[]> = {
  common: ["#A5B4FC", "#E0E7FF", "#93C5FD"],
  uncommon: ["#22D3EE", "#34D399", "#A3E635"],
  rare: ["#00E5FF", "#7C3AED", "#00FFD1"],
  epic: ["#A855F7", "#EC4899", "#7C3AED"],
  mythic: ["#FF00F5", "#FF5E00", "#FACC15"],
  legend: ["#F59E0B", "#F97316", "#FB7185"],
  legendary: ["#F59E0B", "#F97316", "#FB7185"],
};
