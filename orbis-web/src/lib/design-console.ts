import { z } from "zod";

const themeTabSchema = z.object({
  bg: z.string(),
  surface: z.string(),
  text: z.string(),
  mutedText: z.string(),
  primary: z.string(),
  primaryForeground: z.string(),
  secondary: z.string(),
  accent: z.string(),
  success: z.string(),
  warning: z.string(),
  error: z.string(),
  gradientHero: z.string(),
});

const typographyTabSchema = z.object({
  fontSans: z.string(),
  fontMono: z.string(),
  headingWeight: z.number().min(500).max(900),
  baseFontSize: z.string(),
  lineHeight: z.number().min(1.2).max(2),
  headingGradient: z.boolean(),
  advanced: z.object({
    hyphenation: z.boolean(),
    localeAwareSpacing: z.boolean(),
    rtlMode: z.boolean(),
    priceScale: z.number().min(0.8).max(1.6),
  }),
});

const layoutTabSchema = z.object({
  containerWidth: z.enum(["lg", "xl", "2xl"]),
  sectionPadding: z.enum(["tight", "normal", "hero"]),
  radiusMd: z.number().min(4).max(28),
  radiusLg: z.number().min(8).max(36),
  borderWidth: z.number().min(0).max(4),
  shadowStrength: z.number().min(0).max(5),
  advanced: z.object({
    headerDensity: z.enum(["compact", "balanced", "roomy"]),
    footerLayout: z.enum(["dense", "readable"]),
    tapTargetMin44: z.boolean(),
  }),
});

const componentsTabSchema = z.object({
  buttonStyle: z.enum(["solid", "gradient", "outline", "glass"]),
  cardStyle: z.enum(["flat", "elevated", "framed"]),
  inputStyle: z.enum(["soft", "outlined", "underlined"]),
  bestValueStyle: z.enum(["ribbon", "glow", "frame"]),
  limitedStyle: z.enum(["badge", "frame", "glow"]),
  trustBarProminence: z.enum(["tiny", "standard", "strong"]),
  advanced: z.object({
    hoverBehavior: z.enum(["none", "lift", "tilt"]),
    iconBorderPairingAuto: z.boolean(),
    bundleGroupingStyle: z.enum(["stacked", "rail"]),
  }),
});

const motionTabSchema = z.object({
  speed: z.enum(["150ms", "190ms", "220ms"]),
  easing: z.enum(["standard", "subtle", "overshoot"]),
  reducedMotionRespect: z.boolean(),
  reducedMotionForce: z.boolean(),
  motionBudgetLimiter: z.boolean(),
  advanced: z.object({
    ctaMicroBounce: z.boolean(),
    shimmer: z.boolean(),
    cardHoverFx: z.boolean(),
  }),
});

const storeUxTabSchema = z.object({
  headerLayout: z.enum(["left", "center", "split", "minimal"]),
  stickyHeader: z.boolean(),
  stickyBuyCtaMobile: z.boolean(),
  categorySwitchStyle: z.enum(["rail", "grid", "pills"]),
  salePriceMode: z.enum(["strike", "badge"]),
  promoTemplate: z.enum(["sale", "new", "limited"]),
  advanced: z.object({
    searchSuggestionStyle: z.enum(["subtle", "bold"]),
    breadcrumbsEmphasis: z.enum(["low", "normal", "high"]),
    cartCtaLocation: z.enum(["header", "bottom-bar"]),
  }),
});

const zonesSchema = z.object({
  header: z.object({ surface: z.string().optional(), text: z.string().optional() }),
  footer: z.object({ surface: z.string().optional(), text: z.string().optional() }),
  store: z.object({ surface: z.string().optional(), text: z.string().optional() }),
  policies: z.object({ surface: z.string().optional(), text: z.string().optional() }),
  packages: z.object({ surface: z.string().optional(), text: z.string().optional() }),
});

const guardrailsSchema = z.object({
  contrastMode: z.enum(["AA", "AAA"]),
  tapTargetCheck: z.boolean(),
  motionBudgetMeter: z.boolean(),
  altTextRequired: z.boolean(),
  layoutShiftGuard: z.boolean(),
});

const presetSchema = z.object({
  id: z.string(),
  name: z.string(),
});

export const designConsoleSchema = z.object({
  activePresetId: z.string(),
  publishedPresetId: z.string(),
  presets: z.array(presetSchema),
  theme: themeTabSchema,
  typography: typographyTabSchema,
  layout: layoutTabSchema,
  components: componentsTabSchema,
  motion: motionTabSchema,
  storeUx: storeUxTabSchema,
  zones: zonesSchema,
  guardrails: guardrailsSchema,
});

export type DesignConsoleConfig = z.infer<typeof designConsoleSchema>;

export const DEFAULT_DESIGN_CONSOLE: DesignConsoleConfig = {
  activePresetId: "nimbus",
  publishedPresetId: "nimbus",
  presets: [
    { id: "cirrus", name: "Cirrus" },
    { id: "nimbus", name: "Nimbus" },
    { id: "zenith", name: "Zenith" },
    { id: "custom", name: "Custom" },
  ],
  theme: {
    bg: "222 47% 11%",
    surface: "220 20% 17%",
    text: "210 40% 98%",
    mutedText: "215 20% 70%",
    primary: "199 89% 58%",
    primaryForeground: "222 47% 11%",
    secondary: "217 91% 60%",
    accent: "187 92% 42%",
    success: "158 64% 42%",
    warning: "38 92% 50%",
    error: "0 84% 60%",
    gradientHero: "linear-gradient(135deg, hsl(199 89% 58%) 0%, hsl(217 91% 60%) 100%)",
  },
  typography: {
    fontSans: "Inter",
    fontMono: "JetBrains Mono",
    headingWeight: 700,
    baseFontSize: "16px",
    lineHeight: 1.6,
    headingGradient: true,
    advanced: { hyphenation: false, localeAwareSpacing: true, rtlMode: false, priceScale: 1.05 },
  },
  layout: {
    containerWidth: "xl",
    sectionPadding: "normal",
    radiusMd: 12,
    radiusLg: 18,
    borderWidth: 1,
    shadowStrength: 3,
    advanced: { headerDensity: "balanced", footerLayout: "readable", tapTargetMin44: true },
  },
  components: {
    buttonStyle: "gradient",
    cardStyle: "elevated",
    inputStyle: "outlined",
    bestValueStyle: "ribbon",
    limitedStyle: "badge",
    trustBarProminence: "standard",
    advanced: { hoverBehavior: "lift", iconBorderPairingAuto: true, bundleGroupingStyle: "stacked" },
  },
  motion: {
    speed: "190ms",
    easing: "subtle",
    reducedMotionRespect: true,
    reducedMotionForce: false,
    motionBudgetLimiter: true,
    advanced: { ctaMicroBounce: false, shimmer: true, cardHoverFx: true },
  },
  storeUx: {
    headerLayout: "split",
    stickyHeader: true,
    stickyBuyCtaMobile: true,
    categorySwitchStyle: "pills",
    salePriceMode: "badge",
    promoTemplate: "sale",
    advanced: { searchSuggestionStyle: "subtle", breadcrumbsEmphasis: "normal", cartCtaLocation: "header" },
  },
  zones: {
    header: {},
    footer: {},
    store: {},
    policies: {},
    packages: {},
  },
  guardrails: {
    contrastMode: "AA",
    tapTargetCheck: true,
    motionBudgetMeter: true,
    altTextRequired: true,
    layoutShiftGuard: true,
  },
};

export function getDesignConsoleConfig(theme: unknown): DesignConsoleConfig {
  const value = (theme as Record<string, unknown> | null)?.designConsole;
  const parsed = designConsoleSchema.safeParse(value);
  return parsed.success ? parsed.data : DEFAULT_DESIGN_CONSOLE;
}

export function toThemeCssVariables(config: DesignConsoleConfig) {
  const c = config;
  return `:root{--bg:${c.theme.bg};--surface:${c.theme.surface};--fg:${c.theme.text};--muted-fg:${c.theme.mutedText};--primary:${c.theme.primary};--primary-foreground:${c.theme.primaryForeground};--secondary:${c.theme.secondary};--accent:${c.theme.accent};--success:${c.theme.success};--warning:${c.theme.warning};--error:${c.theme.error};--radius-md:${c.layout.radiusMd}px;--radius-lg:${c.layout.radiusLg}px;--border-w:${c.layout.borderWidth}px;--motion-fast:${c.motion.speed};--motion-base:${c.motion.speed};--motion-ease:${c.motion.easing === "overshoot" ? "cubic-bezier(0.16,1,0.3,1)" : c.motion.easing === "standard" ? "cubic-bezier(0.2,0.8,0.2,1)" : "cubic-bezier(0.3,0.7,0.2,1)"};--font-sans:${JSON.stringify(c.typography.fontSans)};--font-mono:${JSON.stringify(c.typography.fontMono)};--hero-gradient:${c.theme.gradientHero};}`;
}

export function getPublishedDesignConfig(theme: unknown) {
  const parsed = getDesignConsoleConfig(theme);
  return parsed;
}

export function getThemeCss(themeJson: unknown) {
  const cfg = getPublishedDesignConfig(themeJson);
  return toThemeCssVariables(cfg);
}
