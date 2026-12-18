export const round2 = (n: number) => Math.round(n * 100) / 100;

const whole = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const paise = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** ₹18,00,000 or ₹0.40 */
export function formatINR(n: number): string {
  const v = round2(n);
  return Number.isInteger(v) ? whole.format(v) : paise.format(v);
}

/** +₹1,29,600, -₹4,680 or ₹0 */
export function formatSignedINR(n: number): string {
  const v = round2(n);
  if (v === 0) return formatINR(0);
  return `${v > 0 ? "+" : "-"}${formatINR(Math.abs(v))}`;
}
