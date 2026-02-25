export type CurrencyOption = { code: string; symbol: string; label: string };

export const DEFAULT_FIAT_CURRENCIES: CurrencyOption[] = [
  { code: "USD", symbol: "$", label: "USD" },
  { code: "EUR", symbol: "€", label: "EUR" },
  { code: "GBP", symbol: "£", label: "GBP" },
  { code: "CAD", symbol: "CA$", label: "CAD" },
  { code: "AUD", symbol: "A$", label: "AUD" },
];

export function formatFiat(amount: number, currencyCode = "USD", locale = "en-US"): string {
  const value = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: currencyCode,
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  }).format(value);
}
