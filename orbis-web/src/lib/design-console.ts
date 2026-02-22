export type DesignConsoleConfig = {
  presets: {
    activePreset: string;
    available: string[];
  };
  theme: {
    primary: string;
    secondary: string;
    accent: string;
    neutralBase: string;
    semanticSuccess: string;
    semanticWarn: string;
    semanticError: string;
    gradientHero: string;
    darkModeAuto: boolean;
    manualThemeStyle: "dropdown" | "pill" | "icon";
    contrastAutoFix: boolean;
  };
  style: {
    radiusScale: number;
    borderThickness: number;
    glassmorphism: boolean;
    cardFrameMode: boolean;
    shadowIntensity: number;
    glowEnabled: boolean;
  };
  typography: {
    headingFont: string;
    bodyFont: string;
    monoFont: string;
    typeScale: "compact" | "standard" | "spacious";
    headingWeight: number;
    bodyLineHeight: number;
    gradientHeaders: boolean;
  };
  layout: {
    baseGrid: 4 | 6 | 8;
    containerWidth: "lg" | "xl" | "2xl";
    sectionPadding: "tight" | "normal" | "hero";
    ruleOfThirdsOverlay: boolean;
    safeAreaOverlay: boolean;
    rhythmChecker: boolean;
  };
  motion: {
    speed: "150ms" | "190ms" | "220ms";
    easing: "standard" | "overshoot" | "subtle";
    reducedMotionRespect: boolean;
    ctaMicroBounce: boolean;
    bestValueShimmer: boolean;
    motionBudgetLimiter: boolean;
  };
  storeUx: {
    headerLayout: "left" | "center" | "split" | "minimal";
    stickyHeader: boolean;
    primaryButtonStyle: "solid" | "gradient" | "outline" | "glass";
    stickyBuyCtaMobile: boolean;
    trustBarDensity: "compact" | "standard" | "spacious";
    promoTemplate: "sale" | "new" | "limited";
  };
  preview: {
    device: "desktop" | "mobile";
    reducedMotion: boolean;
    showThirds: boolean;
    showSafeArea: boolean;
  };
  guardrails: {
    contrastAA: boolean;
    tapTargetCheck: boolean;
    busyUiWarnings: boolean;
  };
};

export const DEFAULT_DESIGN_CONSOLE: DesignConsoleConfig = {
  presets: {
    activePreset: "Nimbus",
    available: ["Cirrus", "Nimbus", "Zenith"],
  },
  theme: {
    primary: "#38bdf8",
    secondary: "#60a5fa",
    accent: "#22d3ee",
    neutralBase: "#0f172a",
    semanticSuccess: "#10b981",
    semanticWarn: "#f59e0b",
    semanticError: "#ef4444",
    gradientHero: "linear-gradient(135deg, #38bdf8 0%, #60a5fa 100%)",
    darkModeAuto: true,
    manualThemeStyle: "pill",
    contrastAutoFix: true,
  },
  style: {
    radiusScale: 12,
    borderThickness: 1,
    glassmorphism: true,
    cardFrameMode: true,
    shadowIntensity: 3,
    glowEnabled: true,
  },
  typography: {
    headingFont: "Inter",
    bodyFont: "Inter",
    monoFont: "JetBrains Mono",
    typeScale: "standard",
    headingWeight: 700,
    bodyLineHeight: 1.6,
    gradientHeaders: true,
  },
  layout: {
    baseGrid: 8,
    containerWidth: "xl",
    sectionPadding: "normal",
    ruleOfThirdsOverlay: true,
    safeAreaOverlay: true,
    rhythmChecker: true,
  },
  motion: {
    speed: "190ms",
    easing: "subtle",
    reducedMotionRespect: true,
    ctaMicroBounce: false,
    bestValueShimmer: true,
    motionBudgetLimiter: true,
  },
  storeUx: {
    headerLayout: "split",
    stickyHeader: true,
    primaryButtonStyle: "gradient",
    stickyBuyCtaMobile: true,
    trustBarDensity: "standard",
    promoTemplate: "sale",
  },
  preview: {
    device: "desktop",
    reducedMotion: false,
    showThirds: true,
    showSafeArea: true,
  },
  guardrails: {
    contrastAA: true,
    tapTargetCheck: true,
    busyUiWarnings: true,
  },
};

export function getDesignConsoleConfig(theme: unknown): DesignConsoleConfig {
  const value = (theme as Record<string, unknown> | null)?.designConsole;
  if (!value || typeof value !== "object") return DEFAULT_DESIGN_CONSOLE;
  return {
    ...DEFAULT_DESIGN_CONSOLE,
    ...(value as Partial<DesignConsoleConfig>),
  };
}
