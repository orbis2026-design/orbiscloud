export const BRAND = {
  name: "Orbis",
  gradient: ["#38bdf8", "#60a5fa"],
} as const;

export type RankKey = "cirrus" | "cumulus" | "stratus" | "nimbus" | "zenith";

export const RANKS: Record<RankKey, { label: string; from: string; to: string }> = {
  cirrus: { label: "Cirrus", from: "#8EDCFF", to: "#D8F4FF" },
  cumulus: { label: "Cumulus", from: "#FFB3C7", to: "#FFF0D8" },
  stratus: { label: "Stratus", from: "#A8FFE3", to: "#FFF2B0" },
  nimbus: { label: "Nimbus", from: "#D3B6FF", to: "#6FA8FF" },
  zenith: { label: "Zenith", from: "#9FB7FF", to: "#FFEAA6" },
};
