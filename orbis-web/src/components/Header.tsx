"use client";

import { CurrencySwitcher } from "@/components/currency-switcher";

type CurrencyOption = { code: string; symbol: string; label: string };

type HeaderProps = {
  options: CurrencyOption[];
  fallbackCode: string;
};

export function Header({ options, fallbackCode }: HeaderProps) {
  return <CurrencySwitcher options={options} fallbackCode={fallbackCode} />;
}
