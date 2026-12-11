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
