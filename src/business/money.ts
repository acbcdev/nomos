export function currencyScale(currency: string, locale = "es-CO") {
  return (
    new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
    }).resolvedOptions().maximumFractionDigits ?? 2
  );
}

export function parseMinorUnits(
  input: string,
  scale: number,
  decimalSeparator = ",",
): bigint | null {
  const value = input.trim().replace(/\s/g, "");
  const separator = decimalSeparator === "," ? "," : "\\.";
  const pattern = new RegExp(`^-?(?:0|[1-9]\\d*)(?:${separator}(\\d+))?$`);
  const match = value.match(pattern);
  if (!match || (match[1]?.length ?? 0) > scale) return null;
  const [signedWhole, fraction = ""] = value.split(decimalSeparator);
  const negative = signedWhole.startsWith("-");
  const whole = negative ? signedWhole.slice(1) : signedWhole;
  const factor = 10n ** BigInt(scale);
  const amount =
    BigInt(whole) * factor + BigInt((fraction + "0".repeat(scale)).slice(0, scale) || "0");
  return negative ? -amount : amount;
}

export function formatMinorUnits(amount: bigint, currency: string, locale: string) {
  const scale = currencyScale(currency, locale);
  const factor = 10n ** BigInt(scale);
  const whole = amount / factor;
  const fraction = (amount < 0n ? -amount : amount) % factor;
  const formatter = new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
  const formattedWhole = amount < 0n && whole === 0n ? -0 : whole;
  const parts = formatter.formatToParts(formattedWhole);
  if (scale === 0) return parts.map(({ value }) => value).join("");
  const decimal = decimalSeparator(locale);
  const insertAt = parts.findLastIndex(({ type }) => type === "integer") + 1;
  parts.splice(
    insertAt,
    0,
    { type: "decimal", value: decimal },
    { type: "fraction", value: fraction.toString().padStart(scale, "0") },
  );
  return parts.map(({ value }) => value).join("");
}

export function roundCalculatedMinorUnits(numerator: bigint, denominator: bigint) {
  if (denominator === 0n) throw new RangeError("El divisor no puede ser cero.");
  const sign = numerator < 0n !== denominator < 0n ? -1n : 1n;
  const n = numerator < 0n ? -numerator : numerator;
  const d = denominator < 0n ? -denominator : denominator;
  return sign * ((n + d / 2n) / d);
}

export function decimalSeparator(locale: string) {
  return (
    new Intl.NumberFormat(locale).formatToParts(1.1).find(({ type }) => type === "decimal")
      ?.value ?? ","
  );
}

/** Formats minor units into a plain decimal string accepted by `parseMinorUnits`. */
export function formatInputMinorUnits(amount: bigint, currency: string, locale: string) {
  const scale = currencyScale(currency, locale);
  const negative = amount < 0n;
  const abs = negative ? -amount : amount;
  if (scale === 0) return `${negative ? "-" : ""}${abs}`;
  const factor = 10n ** BigInt(scale);
  const whole = abs / factor;
  const fraction = (abs % factor).toString().padStart(scale, "0");
  return `${negative ? "-" : ""}${whole}${decimalSeparator(locale)}${fraction}`;
}

/** Up to 3 rounded bill tenders strictly above `total`, scaled to the currency. */
export function suggestedCashTenders(total: bigint, currency: string, locale: string) {
  if (total <= 0n) return [];
  const scale = currencyScale(currency, locale);
  const factor = 10n ** BigInt(scale);
  const steps =
    scale === 0
      ? [1000n, 2000n, 5000n, 10000n, 20000n, 50000n, 100000n]
      : [1n, 2n, 5n, 10n, 20n, 50n, 100n].map((unit) => unit * factor);
  const unique: bigint[] = [];
  for (const step of steps) {
    const rounded = ((total + step - 1n) / step) * step;
    if (rounded > total && !unique.includes(rounded)) unique.push(rounded);
    if (unique.length === 3) break;
  }
  return unique;
}
