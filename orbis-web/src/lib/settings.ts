import { unstable_cache } from "next/cache";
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

const getSiteSettingsCached = unstable_cache(
  async () => {
    const row = await prisma.siteSettings.findUnique({ where: { id: 1 } });
    return row ?? (await prisma.siteSettings.create({ data: { id: 1, theme: {}, store: {} } }));
  },
  ["site-settings"],
  { revalidate: 60, tags: ["settings"] },
);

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
    featuredKeys: Array.isArray((s.store as any).featuredKeys) ? (s.store as any).featuredKeys : undefined,
  };
}
