import { promises as fs } from "fs";
import path from "path";
import { z } from "zod";

const SiteConfigSchema = z
  .object({
    brand: z
      .object({
        name: z.string().min(1).default("Orbis"),
        storeSuffix: z.string().min(1).default("Store"),
        // Optional logo image for header.
        logoUrl: z.string().default(""),
      })
      .default({ name: "Orbis", storeSuffix: "Store", logoUrl: "" }),

    theme: z
      .object({
        backgroundImageUrl: z.string().default(""),
        backgroundPosition: z.string().default("center"),
        // e.g. "rgba(0,0,0,0.55)" or "linear-gradient(...)"
        backgroundOverlay: z.string().default("rgba(0,0,0,0.55)"),
      })
      .default({
        backgroundImageUrl: "",
        backgroundPosition: "center",
        backgroundOverlay: "rgba(0,0,0,0.55)",
      }),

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

    header: z
      .object({
        enabled: z.boolean().default(true),
        serverLabel: z.string().default("Server Address"),
        serverIp: z.string().default("play.orbis.net"),
        copyLabel: z.string().default("Copy to clipboard"),
        discordUrl: z.string().default(""),
        discordLabel: z.string().default("Join the Discord"),
        howToJoinUrl: z.string().default(""),
        howToJoinLabel: z.string().default("How to Join"),
        tabs: z
          .array(
            z.object({
              label: z.string().min(1),
              href: z.string().min(1),
            })
          )
          .default([
            { label: "Store", href: "/shop" },
            { label: "Ranks", href: "/ranks" },
            { label: "Crates", href: "/crates" },
            { label: "Battle Pass", href: "/battle-pass" },
            { label: "Orbs", href: "/orbs" },
          ]),
      })
      .default({
        enabled: true,
        serverLabel: "Server Address",
        serverIp: "play.orbis.net",
        copyLabel: "Copy to clipboard",
        discordUrl: "",
        discordLabel: "Join the Discord",
        howToJoinUrl: "",
        howToJoinLabel: "How to Join",
        tabs: [
          { label: "Store", href: "/shop" },
          { label: "Ranks", href: "/ranks" },
          { label: "Crates", href: "/crates" },
          { label: "Battle Pass", href: "/battle-pass" },
          { label: "Orbs", href: "/orbs" },
        ],
      }),

footer: z
  .object({
    disclaimer: z.string().default("Not associated with Mojang or Microsoft."),
    links: z
      .array(
        z.object({
          label: z.string().min(1),
          href: z.string().min(1),
        })
      )
      .default([
        { label: "Support", href: "/support" },
        { label: "Terms", href: "/terms" },
        { label: "Privacy", href: "/privacy" },
        { label: "Refund Policy", href: "/refunds" },
      ]),
  })
  .default({
    disclaimer: "Not associated with Mojang or Microsoft.",
    links: [
      { label: "Support", href: "/support" },
      { label: "Terms", href: "/terms" },
      { label: "Privacy", href: "/privacy" },
      { label: "Refund Policy", href: "/refunds" },
    ],
  }),

    support: z
      .object({
        // Prefer a direct ticket link (e.g. Discord channel URL) if you have one.
        ticketUrl: z.string().default(""),
        ticketLabel: z.string().default("Open a support ticket"),
        blurb: z
          .string()
          .default("Fastest path: open a ticket in Discord. Include your in-game name + purchase email."),
      })
      .default({
        ticketUrl: "",
        ticketLabel: "Open a support ticket",
        blurb: "Fastest path: open a ticket in Discord. Include your in-game name + purchase email.",
      }),

    orbs: z
      .object({
        enabled: z.boolean().default(true),
        name: z.string().min(1).default("Orbs"),
        symbol: z.string().min(1).default("✦"),
        // Conversion rate: 1 unit of the store currency = X orbs.
        // Example: { "USD": 100 } => $10.00 shows as 1,000 Orbs.
        perCurrency: z.record(z.number().positive()).default({ USD: 100 }),
        // Optional small-print to explain that Tebex still processes payment in real currency.
        note: z
          .string()
          .default(
            "Prices are shown in Orbs (network currency). Checkout is still processed by Tebex in your local currency."
          ),
      })
      .default({
        enabled: true,
        name: "Orbs",
        symbol: "✦",
        perCurrency: { USD: 100 },
        note: "Prices are shown in Orbs (network currency). Checkout is still processed by Tebex in your local currency.",
      }),

    shop: z
      .object({
        sectionTitle: z.string().default("Shop"),
        intro: z
          .string()
          .default(
            "Ranks, crates, passes. Displayed like item lore. Mapped to Tebex packages by name."
          ),

        // Simple, high-conversion storefront microcopy.
        trustBadges: z
          .array(z.string())
          .default([
            "Instant delivery after Discord link",
            "Secure checkout by Tebex",
            "Cosmetics optional",
            "No pay-to-win",
          ]),

        // Order of sections on /shop.
        sectionOrder: z
          .array(z.enum(["bundles", "ranks", "crates", "passes", "orbs"]))
          .default(["ranks", "crates", "passes", "orbs"]),

        bundles: z
          .array(
            z.object({
              key: z.string().min(1),
              title: z.string().min(1),
              description: z.string().optional(),
              rarity: z.enum(["common", "uncommon", "rare", "epic", "mythic", "legend"]).default("common"),
              // Optional callout chip, e.g. "Most Popular", "Best Value".
              tag: z.string().optional(),
              tagTone: z.enum(["muted", "good", "hot", "value"]).optional(),
              // Item keys that will be added to the basket when buying this bundle.
              itemKeys: z.array(z.string().min(1)).default([]),
              lore: z.array(z.string()).default([]),
            })
          )
          .default([]),
        // A flexible content model so you can iterate via /admin/editor without code changes.
        categories: z
          .array(
            z.object({
              key: z.string().min(1),
              title: z.string().min(1),
              description: z.string().optional(),
              items: z
                .array(
                  z.object({
                    key: z.string().min(1),
                    title: z.string().min(1),
                    // common | rare | epic | legend
                    rarity: z.enum(["common", "uncommon", "rare", "epic", "mythic", "legend"]).default("common"),
                    // If set, overrides the computed Orbs price.
                    orbCost: z.number().int().positive().optional(),
                    // Optional callout chip, e.g. "Most Popular", "Best Value".
                    tag: z.string().optional(),
                    tagTone: z.enum(["muted", "good", "hot", "value"]).optional(),
                    // Matching is done against Tebex package names.
                    tebexNamePatterns: z.array(z.string().min(1)).default([]),
                    // Minecraft-style lore lines (supports § color/format codes).
                    lore: z.array(z.string()).default([]),
                  })
                )
                .default([]),
            })
          )
          .default([]),

        delivery: z
          .object({
            title: z.string().default("How delivery works"),
            steps: z
              .array(z.string())
              .default([
                "Link your Discord so we know who you are.",
                "Checkout via Tebex (secure payments).",
                "Delivery applies to your linked Minecraft account.",
              ]),
            note: z
              .string()
              .default("Need help? Open a ticket and include your in-game name + purchase email."),
          })
          .default({
            title: "How delivery works",
            steps: [
              "Link your Discord so we know who you are.",
              "Checkout via Tebex (secure payments).",
              "Delivery applies to your linked Minecraft account.",
            ],
            note: "Need help? Open a ticket and include your in-game name + purchase email.",
          }),

        cartAddons: z
          .object({
            title: z.string().default("Add-ons"),
            subtitle: z.string().default("Often added with your cart."),
            maxItems: z.number().int().min(1).max(4).default(3),
            preferredKeys: z.array(z.string()).default(["crate_weekly", "battle_pass", "orbs_5000"]),
          })
          .default({
            title: "Add-ons",
            subtitle: "Often added with your cart.",
            maxItems: 3,
            preferredKeys: ["crate_weekly", "battle_pass", "orbs_5000"],
          }),
      })
      .passthrough()
      .default({
        sectionTitle: "Shop",
        intro: "Ranks, crates, passes. Displayed like item lore. Mapped to Tebex packages by name.",
        trustBadges: [
          "Instant delivery after Discord link",
          "Secure checkout by Tebex",
          "Cosmetics optional",
          "No pay-to-win",
        ],
        sectionOrder: ["ranks", "crates", "passes", "orbs"],
        bundles: [
          {
            key: "starter_bundle",
            title: "Starter Bundle",
            description: "A clean first buy: rank + weekly crate.",
            rarity: "rare",
            tag: "Most Popular",
            tagTone: "hot",
            itemKeys: ["rank_cirrus", "crate_weekly"],
            lore: [
              "§bStarter Bundle",
              "§7Includes:",
              "§f- §bCirrus Rank",
              "§f- §eWeekly Crate",
              "§8",
              "§8NBT: §7{type:\"bundle\", key:\"starter\"}",
            ],
          },
          {
            key: "season_bundle",
            title: "Season Bundle",
            description: "Battle Pass + Monthly Crate.",
            rarity: "epic",
            tag: "Season",
            tagTone: "good",
            itemKeys: ["battle_pass", "crate_monthly"],
            lore: [
              "§dSeason Bundle",
              "§7Includes:",
              "§f- §dBattle Pass",
              "§f- §6Monthly Crate",
              "§8",
              "§8NBT: §7{type:\"bundle\", key:\"season\"}",
            ],
          }
        ],
        categories: [
          {
            key: "ranks",
            title: "Ranks",
            description: "Permanent entitlements. Minimal perks. No pay-to-win.",
            items: [
              {
                key: "rank_cirrus",
                title: "Cirrus",
                rarity: "common",
                tebexNamePatterns: ["Rank: Cirrus", "Rank Cirrus", "Cirrus"],
                lore: [
                  "§7Rank: §bCirrus",
                  "§7Homes: §f+2",
                  "§7Command: §f/craft",
                  "§8Discord: §7Role + badge",
                  "§8",
                  "§8NBT: §7{type:\"rank\", tier:\"cirrus\", permanent:1}",
                ],
              },
              {
                key: "rank_cumulus",
                title: "Cumulus",
                rarity: "rare",
                tebexNamePatterns: ["Rank: Cumulus", "Rank Cumulus", "Cumulus"],
                lore: [
                  "§7Rank: §dCumulus",
                  "§7Homes: §f+4 (total)",
                  "§7Command: §f/enderchest",
                  "§7Vault: §f/pv 1",
                  "§8",
                  "§8NBT: §7{type:\"rank\", tier:\"cumulus\", permanent:1}",
                ],
              },
              {
                key: "rank_stratus",
                title: "Stratus",
                rarity: "epic",
                tebexNamePatterns: ["Rank: Stratus", "Rank Stratus", "Stratus"],
                lore: [
                  "§7Rank: §aStratus",
                  "§7Homes: §f+6 (total)",
                  "§7Command: §f/hat",
                  "§7Vault: §f/pv 2",
                  "§8",
                  "§8NBT: §7{type:\"rank\", tier:\"stratus\", permanent:1}",
                ],
              },
              {
                key: "rank_nimbus",
                title: "Nimbus",
                rarity: "epic",
                tebexNamePatterns: ["Rank: Nimbus", "Rank Nimbus", "Nimbus"],
                lore: [
                  "§7Rank: §5Nimbus",
                  "§7Homes: §f+8 (total)",
                  "§7Command: §f/nick",
                  "§7Vault: §f/pv 3",
                  "§8",
                  "§8NBT: §7{type:\"rank\", tier:\"nimbus\", permanent:1}",
                ],
              },
              {
                key: "rank_zenith",
                title: "Zenith",
                rarity: "legend",
                tebexNamePatterns: ["Rank: Zenith", "Rank Zenith", "Zenith"],
                lore: [
                  "§7Rank: §eZenith",
                  "§7Homes: §f+10 (total)",
                  "§7Command: §f/ptime",
                  "§7Vault: §f/pv 5",
                  "§8",
                  "§8NBT: §7{type:\"rank\", tier:\"zenith\", permanent:1}",
                ],
              },
            ],
          },
          {
            key: "crates",
            title: "Crates",
            description: "Keys that roll cosmetics and currency. All cosmetic-forward.",
            items: [
              {
                key: "crate_rare",
                title: "Rare Crate",
                rarity: "rare",
                tebexNamePatterns: ["Crate: Rare", "Rare Crate"],
                lore: [
                  "§bRare Crate",
                  "§7Contains: §fCosmetics (RARE+)",
                  "§7Bonus: §fSmall Orbs roll",
                  "§8",
                  "§8NBT: §7{type:\"crate\", rarity:\"rare\"}",
                ],
              },
              {
                key: "crate_epic",
                title: "Epic Crate",
                rarity: "epic",
                tebexNamePatterns: ["Crate: Epic", "Epic Crate"],
                lore: [
                  "§dEpic Crate",
                  "§7Contains: §fCosmetics (EPIC+)",
                  "§7Bonus: §fMedium Orbs roll",
                  "§8",
                  "§8NBT: §7{type:\"crate\", rarity:\"epic\"}",
                ],
              },
              {
                key: "crate_legend",
                title: "Legend Crate",
                rarity: "legend",
                tebexNamePatterns: ["Crate: Legend", "Legend Crate", "Legendary Crate"],
                lore: [
                  "§6Legend Crate",
                  "§7Contains: §fCosmetics (LEGEND)",
                  "§7Bonus: §fLarge Orbs roll",
                  "§8",
                  "§8NBT: §7{type:\"crate\", rarity:\"legend\"}",
                ],
              },
              {
                key: "crate_weekly",
                title: "Weekly Crate",
                rarity: "rare",
                tag: "Most Popular",
                tagTone: "hot",
                tebexNamePatterns: ["Weekly Crate", "Crate: Weekly"],
                lore: [
                  "§eWeekly Crate",
                  "§7Limit: §f1 per week",
                  "§7Focus: §fCosmetics + Orbs",
                  "§8",
                  "§8NBT: §7{type:\"crate\", cadence:\"weekly\"}",
                ],
              },
              {
                key: "crate_monthly",
                title: "Monthly Crate",
                rarity: "epic",
                tebexNamePatterns: ["Monthly Crate", "Crate: Monthly"],
                lore: [
                  "§6Monthly Crate",
                  "§7Limit: §f1 per month",
                  "§7Focus: §fBigger rolls",
                  "§8",
                  "§8NBT: §7{type:\"crate\", cadence:\"monthly\"}",
                ],
              },
            ],
          },
          {
            key: "passes",
            title: "Passes",
            description: "Time-bounded progression with cosmetic rewards.",
            items: [
              {
                key: "battle_pass",
                title: "Battle Pass",
                rarity: "epic",
                tebexNamePatterns: ["Battle Pass", "Pass: Battle", "Season Pass"],
                lore: [
                  "§dBattle Pass",
                  "§7Unlock tiers by playing",
                  "§7Rewards: §fCosmetics + Orbs",
                  "§8",
                  "§8NBT: §7{type:\"pass\", kind:\"battle\"}",
                ],
              }
            ],
          },
          {
            key: "orbs",
            title: "Orbs",
            description: "Network currency top-ups. Used for cosmetics and passes.",
            items: [
              {
                key: "orbs_1000",
                title: "1,000 Orbs",
                rarity: "common",
                tebexNamePatterns: ["Orbs: 1,000", "1,000 Orbs", "Orbs 1000", "Orbs Pack 1000"],
                lore: [
                  "§bOrbs Pouch",
                  "§7Grants: §f1,000 Orbs",
                  "§8",
                  "§8NBT: §7{type:\"currency\", key:\"orbs\", amount:1000}",
                ],
              },
              {
                key: "orbs_2500",
                title: "2,500 Orbs",
                rarity: "rare",
                tag: "Starter",
                tagTone: "muted",
                tebexNamePatterns: ["Orbs: 2,500", "2,500 Orbs", "Orbs 2500", "Orbs Pack 2500"],
                lore: [
                  "§dOrbs Satchel",
                  "§7Grants: §f2,500 Orbs",
                  "§7Bonus: §f+2% extra",
                  "§8",
                  "§8NBT: §7{type:\"currency\", key:\"orbs\", amount:2500}",
                ],
              },
              {
                key: "orbs_5000",
                title: "5,000 Orbs",
                rarity: "epic",
                tebexNamePatterns: ["Orbs: 5,000", "5,000 Orbs", "Orbs 5000", "Orbs Pack 5000"],
                lore: [
                  "§5Orbs Cache",
                  "§7Grants: §f5,000 Orbs",
                  "§7Bonus: §f+5% extra",
                  "§8",
                  "§8NBT: §7{type:\"currency\", key:\"orbs\", amount:5000}",
                ],
              },
              {
                key: "orbs_10000",
                title: "10,000 Orbs",
                rarity: "legend",
                tag: "Best Value",
                tagTone: "value",
                tebexNamePatterns: ["Orbs: 10,000", "10,000 Orbs", "Orbs 10000", "Orbs Pack 10000"],
                lore: [
                  "§6Orbs Vault",
                  "§7Grants: §f10,000 Orbs",
                  "§7Bonus: §f+10% extra",
                  "§8",
                  "§8NBT: §7{type:\"currency\", key:\"orbs\", amount:10000}",
                ],
              }
            ],
          },
        ],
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

export async function setSiteConfig(next: unknown, opts?: { dryRun?: boolean }): Promise<SiteConfig> {
  const parsed = SiteConfigSchema.parse(next);

  if (opts?.dryRun) {
    return parsed;
  }

  await fs.mkdir(path.dirname(CONFIG_PATH), { recursive: true });
  await fs.writeFile(CONFIG_PATH, JSON.stringify(parsed, null, 2) + "\n", "utf8");
  return parsed;
}
