export function formatOrbs(amount: number, symbol = "✦"): string {
  const n = Math.max(0, Math.floor(amount));
  return `${n.toLocaleString()} ${symbol}`;
}
