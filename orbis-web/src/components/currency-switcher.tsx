"use client";

import { useEffect, useState } from "react";

type CurrencyOption = { code: string; symbol: string; label: string };

const KEY = "orbis.currency";

export function CurrencySwitcher({
  options,
  fallbackCode,
}: {
  options: CurrencyOption[];
  fallbackCode: string;
}) {
  const [code, setCode] = useState(fallbackCode);

  useEffect(() => {
    const stored = window.localStorage.getItem(KEY);
    if (stored && options.some((o) => o.code === stored)) {
      setCode(stored);
    }
  }, [options]);

  function onChange(next: string) {
    setCode(next);
    window.localStorage.setItem(KEY, next);
    document.cookie = `orbis_currency=${encodeURIComponent(next)}; path=/; max-age=31536000; samesite=lax`;
  }

  return (
    <select
      value={code}
      onChange={(e) => onChange(e.target.value)}
      className="h-9 rounded-xl border border-white/10 bg-white/5 px-2 text-sm text-white/85"
      aria-label="Currency"
      title="Currency"
    >
      {options.map((opt) => (
        <option key={opt.code} value={opt.code}>
          {opt.label}
        </option>
      ))}
    </select>
  );
}
