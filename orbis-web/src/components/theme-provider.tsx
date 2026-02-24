"use client";

import { useEffect } from "react";

export function ThemeProvider() {
  useEffect(() => {
    document.documentElement.classList.add("dark");
    document.documentElement.setAttribute("data-theme", "dark");
  }, []);

  return null;
}
