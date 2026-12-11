/**
 * Money helpers. Amounts are stored and summed as whole paise (integers).
 * ₹1 = 100 paise. Never do arithmetic on rupee floats.
 */

export const MAX_AMOUNT_PAISE = 1_00_00_000_00; // ₹1 crore per request

const RUPEE_PATTERN = /^\d+(\.\d{1,2})?$/;

/** Parse "1250", "1250.5", "1250.50" or 1250.5 into paise. Throws on bad input. */
export function rupeesToPaise(input: string | number): number {
  const text = typeof input === "number" ? numberToPlainString(input) : input.trim().replace(/,/g, "");
  if (!RUPEE_PATTERN.test(text)) {
    throw new Error("Amount must be a positive number with at most 2 decimal places");
  }
  const [whole, fraction = ""] = text.split(".");
  const paise = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(paise) || paise <= 0) {
    throw new Error("Amount must be greater than zero");
  }
  if (paise > MAX_AMOUNT_PAISE) {
    throw new Error("Amount exceeds the ₹1,00,00,000 per-request limit");
  }
  return paise;
}

function numberToPlainString(n: number): string {
  if (!Number.isFinite(n)) throw new Error("Amount must be a finite number");
  // Avoid exponent notation and float noise like 0.30000000000000004.
  return Number(n.toFixed(6)).toString();
}

/** 125050 -> "1250.50" */
export function paiseToRupeeString(paise: number): string {
  const sign = paise < 0 ? "-" : "";
  const abs = Math.abs(paise);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

/** 125050 -> "₹1,250.50" (Indian grouping) */
export function formatINR(paise: number): string {
  const [whole, fraction] = paiseToRupeeString(Math.abs(paise)).split(".");
  const last3 = whole.slice(-3);
  const rest = whole.slice(0, -3);
  const grouped = rest ? `${rest.replace(/\B(?=(\d{2})+(?!\d))/g, ",")},${last3}` : last3;
  return `${paise < 0 ? "-" : ""}₹${grouped}.${fraction}`;
}

/** pg returns BIGINT / SUM() as strings; convert safely. */
export function toPaise(value: string | number | null | undefined): number {
  if (value === null || value === undefined) return 0;
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isSafeInteger(n)) throw new Error(`Unsafe money value: ${value}`);
  return n;
}
