export class MoneyError extends Error {}

/** Parses "1,234.5" or 1234.5 into integer paise. Rejects anything finer than a paisa. */
export function parsePaise(input: string | number): number {
  const raw = typeof input === "number" ? String(input) : input.trim().replace(/[₹,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) {
    throw new MoneyError("Enter an amount like 1250 or 1250.50");
  }
  const [whole, fraction = ""] = raw.split(".");
  const paise = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(paise)) throw new MoneyError("That amount is too large");
  return paise;
}

export function formatPaise(paise: number, currency = "INR"): string {
  const sign = paise < 0 ? "-" : "";
  const abs = Math.abs(paise);
  const rupees = Math.floor(abs / 100);
  const cents = abs % 100;
  const whole = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(rupees);
  const symbol = currency === "INR" ? "₹" : `${currency} `;
  if (cents === 0) return `${sign}${symbol}${whole}`;
  return `${sign}${symbol}${whole}.${String(cents).padStart(2, "0")}`;
}

/** "₹1,234.50" for inputs, and never a float in the data path. */
export function paiseToInput(paise: number): string {
  return (paise / 100).toFixed(2).replace(/\.00$/, "");
}
