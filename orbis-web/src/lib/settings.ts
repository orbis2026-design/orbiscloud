import { unstable_cache } from "next/cache";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { DEFAULT_FIAT_CURRENCIES } from "@/lib/currency";

export type ThemeSettings = {
  brandName: string;
  fontSans: string;
  baseFontSize: string;
  backgroundOverlay?: string;
};

export type StoreSettings = {
  currencyName: string;
  currencySymbol: string;
  currencyCode?: string;
  currencyOptions?: Array<{ code: string; symbol: string; label: string }>;
  featuredKeys?: string[];
  backgroundImageUrl?: string;
  logoUrl?: string;
};

const DEFAULT_SITE_SETTINGS = {
  id: 1,
  theme: {},
  store: {},
  backgroundImageUrl: "",
  logoUrl: "",
  updatedAt: new Date(),
  updatedById: null,
};

function hasDatabaseUrl() {
  return typeof process.env.DATABASE_URL === "string" && process.env.DATABASE_URL.trim().length > 0;
}

function isMissingDatabaseUrlError(error: unknown) {
  return error instanceof Error && error.message.includes("Environment variable not found: DATABASE_URL");
}

function isMissingSiteSettingsTable(error: unknown) {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2021" &&
    String(error.meta?.table ?? "").includes("site_settings")
  );
}

async function ensureSiteSettingsTable() {
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "site_settings" (
      "id" INTEGER NOT NULL PRIMARY KEY DEFAULT 1,
      "theme" JSONB NOT NULL DEFAULT '{}',
      "store" JSONB NOT NULL DEFAULT '{}',
      "backgroundImageUrl" TEXT DEFAULT '',
      "logoUrl" TEXT DEFAULT '',
      "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedById" TEXT
    )
  `);

  await prisma.$executeRawUnsafe(`
    INSERT INTO "site_settings" ("id", "theme", "store", "backgroundImageUrl", "logoUrl")
    VALUES (1, '{}'::jsonb, '{}'::jsonb, '', '')
    ON CONFLICT ("id") DO NOTHING
  `);
}

export async function ensureSiteSettingsRow() {
  if (!hasDatabaseUrl()) {
    return DEFAULT_SITE_SETTINGS;
  }

  try {
    const row = await prisma.siteSettings.findUnique({ where: { id: 1 } });
    if (row) return row;
    return await prisma.siteSettings.create({ data: { id: 1, theme: {}, store: {} } });
  } catch (error) {
    if (isMissingDatabaseUrlError(error)) {
      return DEFAULT_SITE_SETTINGS;
    }

    if (!isMissingSiteSettingsTable(error)) throw error;

    await ensureSiteSettingsTable();

    try {
      const row = await prisma.siteSettings.findUnique({ where: { id: 1 } });
      if (row) return row;
      return await prisma.siteSettings.create({ data: { id: 1, theme: {}, store: {} } });
    } catch (retryError) {
      if (isMissingDatabaseUrlError(retryError)) {
        return DEFAULT_SITE_SETTINGS;
      }

      console.error("Failed to initialize site_settings table", retryError);
      return DEFAULT_SITE_SETTINGS;
    }
  }
}

const getSiteSettingsCached = unstable_cache(ensureSiteSettingsRow, ["site-settings"], {
  revalidate: 60,
  tags: ["settings"],
});

export async function getSiteSettings() {
  return getSiteSettingsCached();
}

export async function getThemeSettings(): Promise<ThemeSettings> {
  const s = await getSiteSettings();
  return {
    brandName: String((s.theme as any).brandName ?? "<gradient:#38bdf8:#60a5fa>Orbis</gradient>"),
    fontSans: String((s.theme as any).fontSans ?? "ui-sans-serif"),
    baseFontSize: String((s.theme as any).baseFontSize ?? "16px"),
    backgroundOverlay: String((s.theme as any).backgroundOverlay ?? "rgba(2,6,23,0.72)"),
  };
}

export async function getStoreSettings(): Promise<StoreSettings> {
  const s = await getSiteSettings();
  const store = (s.store as any) ?? {};
  const storeBackgroundImageUrl = String(store.backgroundImageUrl ?? "");
  const storeLogoUrl = String(store.logoUrl ?? "");
  const rowBackgroundImageUrl = String((s as any).backgroundImageUrl ?? "");
  const rowLogoUrl = String((s as any).logoUrl ?? "");

  return {
    currencyName: String(store.currencyName ?? "USD"),
    currencySymbol: String(store.currencySymbol ?? "$"),
    currencyCode: String(store.currencyCode ?? "USD"),
    currencyOptions: Array.isArray(store.currencyOptions)
      ? store.currencyOptions
      : DEFAULT_FIAT_CURRENCIES,
    featuredKeys: Array.isArray(store.featuredKeys) ? store.featuredKeys : undefined,
    backgroundImageUrl: storeBackgroundImageUrl || rowBackgroundImageUrl,
    logoUrl: storeLogoUrl || rowLogoUrl,
  };
}
