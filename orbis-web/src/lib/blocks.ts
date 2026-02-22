import { z } from "zod";

export const HeroBlock = z.object({
  type: z.literal("Hero"),
  title: z.string(),
  subtitle: z.string().optional(),
  ctaLabel: z.string().optional(),
  ctaHref: z.string().optional(),
  imageUrl: z.string().optional(),
});

export const RichTextBlock = z.object({
  type: z.literal("RichText"),
  text: z.string(),
});

export const CTABlock = z.object({
  type: z.literal("CTA"),
  title: z.string(),
  body: z.string().optional(),
  buttonLabel: z.string().optional(),
  buttonHref: z.string().optional(),
});

export const GridBlock = z.object({
  type: z.literal("Grid"),
  items: z
    .array(
      z.object({
        title: z.string(),
        body: z.string().optional(),
        href: z.string().optional(),
      }),
    )
    .default([]),
});

export const FAQBlock = z.object({
  type: z.literal("FAQ"),
  items: z.array(z.object({ q: z.string(), a: z.string() })).default([]),
});

export const GalleryBlock = z.object({
  type: z.literal("Gallery"),
  imageUrls: z.array(z.string()).default([]),
});

export const PricingBlock = z.object({
  type: z.literal("Pricing"),
  items: z
    .array(
      z.object({
        title: z.string(),
        price: z.string(),
        bullets: z.array(z.string()).default([]),
      }),
    )
    .default([]),
});

export const FeatureListBlock = z.object({
  type: z.literal("FeatureList"),
  title: z.string().optional(),
  items: z.array(z.string()).default([]),
});

export const NoticeBlock = z.object({
  type: z.literal("Notice"),
  tone: z.enum(["info", "warn", "success"]).default("info"),
  text: z.string(),
});

export const EmbedBlock = z.object({
  type: z.literal("Embed"),
  title: z.string().optional(),
  url: z.string().url(),
});

export const SpacerBlock = z.object({
  type: z.literal("Spacer"),
  size: z.number().int().min(4).max(96).default(16),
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
]);

export const BlocksSchema = z.array(BlockSchema).default([]);

export type Block = z.infer<typeof BlockSchema>;
