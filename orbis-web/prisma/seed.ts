import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

function env(name: string, fallback?: string): string {
  const v = process.env[name];
  if (v && v.length > 0) return v;
  if (fallback !== undefined) return fallback;
  throw new Error(`Missing env: ${name}`);
}

async function main() {
  const email = env("SEED_ADMIN_EMAIL", "admin@orbis.local").toLowerCase();
  const password = env("SEED_ADMIN_PASSWORD", "adminadmin");
  const username = env("SEED_ADMIN_USERNAME", "OrbisAdmin");

  const passwordHash = await bcrypt.hash(password, 12);

  const admin = await prisma.user.upsert({
    where: { email },
    update: { username, passwordHash, role: "ADMIN" },
    create: { email, username, passwordHash, role: "ADMIN" },
  });

  // Site settings singleton
  await prisma.siteSettings.upsert({
    where: { id: 1 },
    update: {
      theme: {
        brandName: "<gradient:#38bdf8:#60a5fa>Orbis</gradient>",
        fontSans: "ui-sans-serif",
        baseFontSize: "16px",
        backgroundImageUrl: "",
        backgroundOverlay: "rgba(2,6,23,0.72)",
      },
      store: {
        currencyName: "Orbs",
        currencySymbol: "✦",
      },
      updatedById: admin.id,
    },
    create: {
      id: 1,
      theme: {
        brandName: "<gradient:#38bdf8:#60a5fa>Orbis</gradient>",
        fontSans: "ui-sans-serif",
        baseFontSize: "16px",
        backgroundImageUrl: "",
        backgroundOverlay: "rgba(2,6,23,0.72)",
      },
      store: {
        currencyName: "Orbs",
        currencySymbol: "✦",
      },
      updatedById: admin.id,
    },
  });

  // Products
  const products = [
    // Ranks
    { key: "rank_cirrus", category: "ranks", title: "Cirrus", blurb: "+2 Homes • /craft", rarity: "rare", orbsPrice: 990, lore: ["§7Minimal perks. No pay-to-win.", "§b+2 Homes", "§b/craft", "§7Discord badge"] },
    { key: "rank_cumulus", category: "ranks", title: "Cumulus", blurb: "+4 Homes • /enderchest", rarity: "epic", orbsPrice: 1990, lore: ["§7More utility.", "§d+4 Homes (total)", "§d/enderchest", "§7Discord role color"] },
    { key: "rank_stratus", category: "ranks", title: "Stratus", blurb: "+6 Homes • /pv 1", rarity: "epic", orbsPrice: 2990, lore: ["§7Convenience tier.", "§d+6 Homes (total)", "§d/pv 1", "§7Cosmetics slot"] },
    { key: "rank_nimbus", category: "ranks", title: "Nimbus", blurb: "+8 Homes • /pv 2", rarity: "mythic", orbsPrice: 4990, lore: ["§7High utility.", "§d+8 Homes (total)", "§d/pv 2", "§7More cosmetics"] },
    { key: "rank_zenith", category: "ranks", title: "Zenith", blurb: "+10 Homes • /pv 3", rarity: "legend", orbsPrice: 7990, lore: ["§7Top tier utility.", "§6+10 Homes (total)", "§6/pv 3", "§7Premium badge"] },

    // Crates
    { key: "crate_common", category: "crates", title: "Common Crate", blurb: "Cosmetics + resources", rarity: "common", orbsPrice: 250, lore: ["§7A small roll of the dice.", "§fCommon cosmetics", "§7Minor boosts"] },
    { key: "crate_rare", category: "crates", title: "Rare Crate", blurb: "Better cosmetics", rarity: "rare", orbsPrice: 650, lore: ["§7A better roll.", "§bRare cosmetics", "§7Chance at epic"] },
    { key: "crate_epic", category: "crates", title: "Epic Crate", blurb: "Best cosmetics", rarity: "epic", orbsPrice: 1290, lore: ["§7High tier cosmetics.", "§dEpic cosmetics", "§7Chance at mythic"] },
    { key: "crate_weekly", category: "crates", title: "Weekly Crate", blurb: "Weekly refresh", rarity: "rare", orbsPrice: 490, lore: ["§7Weekly limited crate.", "§bIncludes exclusive drops"] },
    { key: "crate_monthly", category: "crates", title: "Monthly Crate", blurb: "Monthly refresh", rarity: "mythic", orbsPrice: 1490, lore: ["§7Monthly limited crate.", "§dHigher drop rates"] },

    // Battle Pass (subscription-like product)
    { key: "battle_pass_monthly", category: "passes", title: "Battle Pass", blurb: "Monthly premium pass", rarity: "legend", orbsPrice: 2490, lore: ["§6Monthly premium pass", "§7One-time monthly or recurring (choose at checkout)", "§7Includes cosmetics + progression perks"] },

    // Orbs packs
    { key: "orbs_1000", category: "orbs", title: "1,000 Orbs", blurb: "Top-up pack", rarity: "uncommon", orbsPrice: 1000, lore: ["§7Network currency.", "§aUse Orbs in the store"] },
    { key: "orbs_5000", category: "orbs", title: "5,000 Orbs", blurb: "Best value", rarity: "rare", orbsPrice: 5000, lore: ["§7Network currency.", "§bBetter value per Orb"] },
    { key: "orbs_10000", category: "orbs", title: "10,000 Orbs", blurb: "Best value", rarity: "epic", orbsPrice: 10000, lore: ["§7Network currency.", "§dHighest value tier"] },
  ];

  for (const p of products) {
    await prisma.product.upsert({
      where: { key: p.key },
      update: {
        category: p.category,
        title: p.title,
        blurb: p.blurb,
        rarity: p.rarity,
        orbsPrice: p.orbsPrice,
        lore: p.lore,
        active: true,
      },
      create: {
        key: p.key,
        category: p.category,
        title: p.title,
        blurb: p.blurb,
        rarity: p.rarity,
        orbsPrice: p.orbsPrice,
        lore: p.lore,
        active: true,
      },
    });
  }

  // Sample pages
  const homeBlocks = [
    { type: "Hero", title: "Orbis Network", subtitle: "A clean, fast webstore that grows into a full network site.", ctaLabel: "Open Store", ctaHref: "/store" },
    { type: "Notice", tone: "info", text: "Link your Discord account to ensure instant delivery." },
    { type: "FAQ", items: [{ q: "Is this pay-to-win?", a: "No. Ranks are utility + cosmetics. PvP is enabled everywhere." }] }
  ];

  const home = await prisma.page.upsert({
    where: { slug: "home" },
    update: {
      title: "Home",
      draftBlocks: homeBlocks,
      publishedBlocks: homeBlocks,
      status: "PUBLISHED",
      publishedAt: new Date(),
      updatedById: admin.id,
    },
    create: {
      slug: "home",
      title: "Home",
      draftBlocks: homeBlocks,
      publishedBlocks: homeBlocks,
      status: "PUBLISHED",
      publishedAt: new Date(),
      createdById: admin.id,
      updatedById: admin.id,
    },
  });

  await prisma.pageRevision.create({
    data: {
      pageId: home.id,
      snapshot: homeBlocks,
      createdById: admin.id,
    },
  });

  await prisma.auditLog.create({
    data: {
      actorUserId: admin.id,
      actorEmail: admin.email,
      action: "seed.complete",
      targetType: "system",
      metadata: { products: products.length },
    },
  });

  console.log("Seed complete.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
