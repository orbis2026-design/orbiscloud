"use client";

import { useEffect, useState } from "react";

const THEME_KEY = "orbis.theme";

type ThemeMode = "dark" | "light" | "system";

const labels: Record<ThemeMode, string> = {
  dark: "Dark",
  light: "Light",
  system: "System",
};

function resolveSystemTheme() {
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function applyTheme(mode: ThemeMode) {
  const effective = mode === "system" ? resolveSystemTheme() : mode;
  document.documentElement.setAttribute("data-theme", effective);
}

export function ThemeToggle() {
  const [mode, setMode] = useState<ThemeMode>("system");

  useEffect(() => {
    const stored = window.localStorage.getItem(THEME_KEY) as ThemeMode | null;
    const initial: ThemeMode = stored === "dark" || stored === "light" || stored === "system" ? stored : "system";
    setMode(initial);
  }, []);

  function cycleTheme() {
    const order: ThemeMode[] = ["system", "dark", "light"];
    const next = order[(order.indexOf(mode) + 1) % order.length];
    setMode(next);
    window.localStorage.setItem(THEME_KEY, next);
    applyTheme(next);
  }

  return (
    <button
      type="button"
      onClick={cycleTheme}
      className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white/80 hover:bg-white/10"
      aria-label={`Theme: ${labels[mode]}. Click to switch theme mode.`}
      title={`Theme: ${labels[mode]}`}
    >
      {labels[mode]}
    </button>
  );
}
