import { z } from "zod";

const ProductPanelSchema = z.object({
  packageKey: z.string().min(1),
  imageUrl: z.string().optional(),
  badges: z.array(z.string()).default([]),
  bestValue: z.boolean().default(false),
  order: z.number().int().min(0).default(0),
});

export const HeroBlock = z.object({
  type: z.literal("Hero"),
  title: z.string(),
  subtitle: z.string().optional(),
  ctaLabel: z.string().optional(),
  ctaHref: z.string().optional(),
  imageUrl: z.string().optional(),
});

export const RichTextBlock = z.object({ type: z.literal("RichText"), text: z.string() });
export const CTABlock = z.object({
  type: z.literal("CTA"),
  title: z.string(),
  body: z.string().optional(),
  buttonLabel: z.string().optional(),
  buttonHref: z.string().optional(),
});
export const GridBlock = z.object({
  type: z.literal("Grid"),
  items: z.array(z.object({ title: z.string(), body: z.string().optional(), href: z.string().optional() })).default([]),
});
export const FAQBlock = z.object({ type: z.literal("FAQ"), items: z.array(z.object({ q: z.string(), a: z.string() })).default([]) });
export const GalleryBlock = z.object({ type: z.literal("Gallery"), imageUrls: z.array(z.string()).default([]) });
export const PricingBlock = z.object({
  type: z.literal("Pricing"),
  items: z.array(z.object({ title: z.string(), price: z.string(), bullets: z.array(z.string()).default([]) })).default([]),
});
export const FeatureListBlock = z.object({ type: z.literal("FeatureList"), title: z.string().optional(), items: z.array(z.string()).default([]) });
export const NoticeBlock = z.object({ type: z.literal("Notice"), tone: z.enum(["info", "warn", "success"]).default("info"), text: z.string() });
export const EmbedBlock = z.object({ type: z.literal("Embed"), title: z.string().optional(), url: z.string().url() });
export const SpacerBlock = z.object({ type: z.literal("Spacer"), size: z.number().int().min(4).max(96).default(16) });

export const FeaturedPackagesBlock = z.object({
  type: z.literal("FeaturedPackages"),
  title: z.string().default("Featured packages"),
  panels: z.array(ProductPanelSchema).default([]),
});

export const CategoryGridBlock = z.object({
  type: z.literal("CategoryGrid"),
  title: z.string().default("Shop categories"),
  items: z.array(z.object({ title: z.string(), href: z.string(), imageUrl: z.string().optional() })).default([]),
});

export const PackageHeroBlock = z.object({
  type: z.literal("PackageHero"),
  packageKey: z.string(),
  headline: z.string().optional(),
  imageUrl: z.string().optional(),
  badges: z.array(z.string()).default([]),
});

export const TrustBarBlock = z.object({
  type: z.literal("TrustBar"),
  items: z.array(z.object({ label: z.string(), value: z.string() })).default([]),
});

export const PromoBannerBlock = z.object({
  type: z.literal("PromoBanner"),
  text: z.string(),
  ctaLabel: z.string().optional(),
  ctaHref: z.string().optional(),
});

export const StoreFAQBlock = z.object({
  type: z.literal("StoreFAQ"),
  title: z.string().default("Frequently asked questions"),
  items: z.array(z.object({ q: z.string(), a: z.string() })).default([]),
});

export const BlockSchema = z.discriminatedUnion("type", [
  HeroBlock,
  RichTextBlock,
  CTABlock,
  GridBlock,
  FAQBlock,
  GalleryBlock,
  PricingBlock,
  FeatureListBlock,
  NoticeBlock,
  EmbedBlock,
  SpacerBlock,
  FeaturedPackagesBlock,
  CategoryGridBlock,
  PackageHeroBlock,
  TrustBarBlock,
  PromoBannerBlock,
  StoreFAQBlock,
]);

export const BlocksSchema = z.array(BlockSchema).default([]);

export type ProductPanelConfig = z.infer<typeof ProductPanelSchema>;
export type Block = z.infer<typeof BlockSchema>;
