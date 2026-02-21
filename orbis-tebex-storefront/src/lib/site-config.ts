import { promises as fs } from "fs";
import path from "path";
import { z } from "zod";

const SiteConfigSchema = z
  .object({
    brand: z
      .object({
        name: z.string().min(1).default("Orbis"),
        storeSuffix: z.string().min(1).default("Store"),
      })
      .default({ name: "Orbis", storeSuffix: "Store" }),

    home: z
      .object({
        kicker: z.string().default("Premium. Minimal. Fast checkout."),
        title: z.string().default("Orbis Store"),
        subtitle: z
          .string()
          .default("Tebex handles payments. Orbis handles identity and delivery. You get a clean, seamless storefront."),
        badges: z
          .array(z.string())
          .default(["Ranks first", "Discord-linked delivery", "Embedded checkout"]),
      })
      .default({
        kicker: "Premium. Minimal. Fast checkout.",
        title: "Orbis Store",
        subtitle: "Tebex handles payments. Orbis handles identity and delivery. You get a clean, seamless storefront.",
        badges: ["Ranks first", "Discord-linked delivery", "Embedded checkout"],
      }),

    ranks: z
      .object({
        sectionTitle: z.string().default("Ranks"),
        cardSubtitleFallback: z.string().default("Minimal perks. Cosmetics stay optional."),
        bullets: z
          .array(z.string())
          .default(["Rank badge + role sync", "Network-wide entitlement delivery", "Fast checkout flow"]),
        detailsToastTitle: z.string().default("Tip"),
        detailsToastBody: z
          .string()
          .default("Keep descriptions short. Let the rank card and delivery promise do the selling."),
      })
      .default({
        sectionTitle: "Ranks",
        cardSubtitleFallback: "Minimal perks. Cosmetics stay optional.",
        bullets: ["Rank badge + role sync", "Network-wide entitlement delivery", "Fast checkout flow"],
        detailsToastTitle: "Tip",
        detailsToastBody: "Keep descriptions short. Let the rank card and delivery promise do the selling.",
      }),

    nextUp: z
      .object({
        title: z.string().default("Next up"),
        body: z
          .string()
          .default(
            "Ranks now auto-map to Tebex packages by name. Next: identity gating via Orbis Cloud and webhook-driven delivery status."
          ),
      })
      .default({
        title: "Next up",
        body: "Ranks now auto-map to Tebex packages by name. Next: identity gating via Orbis Cloud and webhook-driven delivery status.",
      }),
  })
  // allow you to add new fields without breaking parsing
  .passthrough();

export type SiteConfig = z.infer<typeof SiteConfigSchema>;

export const DEFAULT_SITE_CONFIG: SiteConfig = SiteConfigSchema.parse({});

const CONFIG_PATH = path.join(process.cwd(), "data", "site-config.json");

export async function getSiteConfig(): Promise<SiteConfig> {
  try {
    const raw = await fs.readFile(CONFIG_PATH, "utf8");
    const json = JSON.parse(raw);
    return SiteConfigSchema.parse(json);
  } catch (e: any) {
    // File missing or invalid JSON: fall back to defaults.
    if (e?.code !== "ENOENT") {
      console.warn("[site-config] using defaults due to read/parse error:", e);
    }
    return DEFAULT_SITE_CONFIG;
  }
}

export async function setSiteConfig(next: unknown): Promise<SiteConfig> {
  const parsed = SiteConfigSchema.parse(next);
  await fs.mkdir(path.dirname(CONFIG_PATH), { recursive: true });
  await fs.writeFile(CONFIG_PATH, JSON.stringify(parsed, null, 2) + "\n", "utf8");
  return parsed;
}
