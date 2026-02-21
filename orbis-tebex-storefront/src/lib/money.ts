export function formatMoney(amount: number | undefined, currency: string | undefined) {
  if (amount === undefined || Number.isNaN(amount)) return "—";
  const cur = currency || "USD";
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency: cur }).format(amount);
  } catch {
    // Fallback if currency code invalid
    return `${amount.toFixed(2)} ${cur}`;
  }
}
