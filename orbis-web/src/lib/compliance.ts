import type { Block } from "@/lib/blocks";

export type ComplianceMode = "warn" | "block";

const DEFAULT_BLOCKED_PHRASES = [
  "pay to win",
  "p2w",
  "guaranteed win",
  "combat advantage",
  "gacha",
  "lootbox",
  "gambling",
  "real money advantage",
];

export function extractBlockText(blocks: Block[]): string {
  const values: string[] = [];

  function walk(value: unknown) {
    if (typeof value === "string") values.push(value);
    else if (Array.isArray(value)) value.forEach(walk);
    else if (value && typeof value === "object") Object.values(value).forEach(walk);
  }

  blocks.forEach(walk);
  return values.join(" \n ").toLowerCase();
}

export function scanCompliance(blocks: Block[], phrases: string[] = DEFAULT_BLOCKED_PHRASES) {
  const text = extractBlockText(blocks);
  const normalized = phrases.map((p) => p.trim().toLowerCase()).filter(Boolean);
  const hits = normalized.filter((phrase) => text.includes(phrase));

  return {
    hits,
    phrases: normalized,
  };
}

export function getComplianceConfigFromStoreSettings(store: unknown): {
  mode: ComplianceMode;
  blockedPhrases: string[];
} {
  const obj = (store ?? {}) as Record<string, unknown>;
  const mode = obj.complianceMode === "warn" ? "warn" : "block";
  const blockedPhrases = Array.isArray(obj.complianceBlockedPhrases)
    ? obj.complianceBlockedPhrases.map((x) => String(x))
    : DEFAULT_BLOCKED_PHRASES;

  return { mode, blockedPhrases };
}

export const COMPLIANCE_SAFE_SNIPPETS = [
  "Cosmetic-only perks and visual personalization.",
  "Quality-of-life convenience features with no combat/stat advantage.",
  "Secure checkout handled by Tebex and support available for delivery issues.",
];
