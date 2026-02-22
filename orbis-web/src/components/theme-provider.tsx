"use client";

import { useEffect } from "react";

const THEME_KEY = "orbis.theme";

type ThemeMode = "dark" | "light" | "system";

function resolveSystemTheme() {
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function applyTheme(mode: ThemeMode) {
  const effective = mode === "system" ? resolveSystemTheme() : mode;
  document.documentElement.setAttribute("data-theme", effective);
}

export function ThemeProvider() {
  useEffect(() => {
    const stored = window.localStorage.getItem(THEME_KEY) as ThemeMode | null;
    const mode: ThemeMode = stored === "dark" || stored === "light" || stored === "system" ? stored : "system";

    applyTheme(mode);

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      const latest = (window.localStorage.getItem(THEME_KEY) as ThemeMode | null) ?? "system";
      if (latest === "system") applyTheme("system");
    };

    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  return null;
}
