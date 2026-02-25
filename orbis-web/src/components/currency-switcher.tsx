"use client";

import { useEffect, useMemo, useState } from "react";

type CurrencyOption = { code: string; symbol: string; label: string };

const KEY = "orbis.currency";

const DEFAULT_FIAT_OPTIONS: CurrencyOption[] = [
  { code: "USD", symbol: "$", label: "USD" },
  { code: "EUR", symbol: "€", label: "EUR" },
  { code: "GBP", symbol: "£", label: "GBP" },
  { code: "CAD", symbol: "CA$", label: "CAD" },
  { code: "AUD", symbol: "A$", label: "AUD" },
];

export function CurrencySwitcher({
  options,
  fallbackCode,
  className,
}: {
  options: CurrencyOption[];
  fallbackCode: string;
  className?: string;
}) {
  const mergedOptions = useMemo(() => {
    const map = new Map(DEFAULT_FIAT_OPTIONS.map((option) => [option.code, option]));
    for (const option of options) {
      map.set(option.code, option);
    }
    return Array.from(map.values());
  }, [options]);

  const [code, setCode] = useState(fallbackCode);

  useEffect(() => {
    const stored = window.localStorage.getItem(KEY);
    if (stored && mergedOptions.some((option) => option.code === stored)) {
      setCode(stored);
      return;
    }

    if (mergedOptions.some((option) => option.code === fallbackCode)) {
      setCode(fallbackCode);
      return;
    }

    setCode(mergedOptions[0]?.code ?? "USD");
  }, [fallbackCode, mergedOptions]);

  function onChange(next: string) {
    setCode(next);
    window.localStorage.setItem(KEY, next);
    document.cookie = `orbis_currency=${encodeURIComponent(next)}; path=/; max-age=31536000; samesite=lax`;
  }

  return (
    <select
      value={code}
      onChange={(e) => onChange(e.target.value)}
      className={`h-9 rounded-xl border border-white/10 bg-white/5 px-2 text-sm text-white/85 ${className ?? ""}`}
      aria-label="Currency"
      title="Currency"
    >
      {mergedOptions.map((option) => (
        <option key={option.code} value={option.code}>
          {option.label}
        </option>
      ))}
    </select>
  );
}
