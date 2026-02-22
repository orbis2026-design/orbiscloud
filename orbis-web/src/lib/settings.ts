import { unstable_cache } from "next/cache";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";

export type ThemeSettings = {
  brandName: string;
  fontSans: string;
  baseFontSize: string;
  backgroundImageUrl?: string;
  backgroundOverlay?: string;
};

export type StoreSettings = {
  currencyName: string;
  currencySymbol: string;
  featuredKeys?: string[];
};

const DEFAULT_SITE_SETTINGS = {
  id: 1,
  theme: {},
  store: {},
  updatedAt: new Date(),
  updatedById: null,
};

function isMissingSiteSettingsTable(error: unknown) {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2021" &&
    String(error.meta?.table ?? "").includes("site_settings")
  );
}

function isDuplicateRelationError(error: unknown) {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2010" &&
    String(error.meta?.code ?? "") === "42P07"
  );
}

async function ensureSiteSettingsTable() {
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS public.site_settings (
        id INTEGER NOT NULL PRIMARY KEY DEFAULT 1,
        theme JSONB NOT NULL DEFAULT '{}'::jsonb,
        store JSONB NOT NULL DEFAULT '{}'::jsonb,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedById" TEXT
      )
    `);
  } catch (error) {
    if (!isDuplicateRelationError(error)) throw error;
  }

  await prisma.$executeRawUnsafe(`
    INSERT INTO public.site_settings (id, theme, store)
    VALUES (1, '{}'::jsonb, '{}'::jsonb)
    ON CONFLICT (id) DO NOTHING
  `);
}

export async function ensureSiteSettingsRow() {
  try {
    const row = await prisma.siteSettings.findUnique({ where: { id: 1 } });
    if (row) return row;
    return await prisma.siteSettings.create({ data: { id: 1, theme: {}, store: {} } });
  } catch (error) {
    if (!isMissingSiteSettingsTable(error)) throw error;

    await ensureSiteSettingsTable();

    try {
      const row = await prisma.siteSettings.findUnique({ where: { id: 1 } });
      if (row) return row;
      return await prisma.siteSettings.create({ data: { id: 1, theme: {}, store: {} } });
    } catch (retryError) {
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
    backgroundImageUrl: String((s.theme as any).backgroundImageUrl ?? ""),
    backgroundOverlay: String((s.theme as any).backgroundOverlay ?? "rgba(2,6,23,0.72)"),
  };
}

export async function getStoreSettings(): Promise<StoreSettings> {
  const s = await getSiteSettings();
  return {
    currencyName: String((s.store as any).currencyName ?? "Orbs"),
    currencySymbol: String((s.store as any).currencySymbol ?? "✦"),
    featuredKeys: Array.isArray((s.store as any).featuredKeys)
      ? (s.store as any).featuredKeys
      : undefined,
  };
}
