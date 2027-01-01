const units = {
  mg: { family: "mass", numerator: 1n, denominator: 1000n },
  g: { family: "mass", numerator: 1n, denominator: 1n },
  kg: { family: "mass", numerator: 1000n, denominator: 1n },
  ml: { family: "volume", numerator: 1n, denominator: 1n },
  l: { family: "volume", numerator: 1000n, denominator: 1n },
  unit: { family: "count", numerator: 1n, denominator: 1n },
} as const;
export type InventoryUnit = keyof typeof units;
export type QuantityRatio = { numerator: bigint; denominator: bigint };

/** The units a quantity in `unit` can also be written in. */
export const compatibleUnits = (unit: InventoryUnit) =>
  (Object.keys(units) as InventoryUnit[]).filter((id) => units[id].family === units[unit].family);

function decimal(value: string) {
  const match = value.trim().match(/^(0|[1-9]\d*)(?:\.(\d{1,6}))?$/);
  if (!match) return null;
  const scale = 10n ** BigInt(match[2]?.length ?? 0);
  return { numerator: BigInt(match[1]) * scale + BigInt(match[2] ?? "0"), denominator: scale };
}

export function convertQuantityRatio(
  value: string,
  from: InventoryUnit,
  to: InventoryUnit,
): QuantityRatio | null {
  const source = units[from],
    target = units[to],
    parsed = decimal(value);
  if (!parsed || source.family !== target.family) return null;
  const numerator = parsed.numerator * source.numerator * target.denominator;
  const denominator = parsed.denominator * source.denominator * target.numerator;
  const divisor = gcd(numerator, denominator);
  return { numerator: numerator / divisor, denominator: denominator / divisor };
}

function gcd(left: bigint, right: bigint): bigint {
  while (right !== 0n) [left, right] = [right, left % right];
  return left;
}

export function convertQuantity(
  value: string,
  from: InventoryUnit,
  to: InventoryUnit,
): string | null {
  const ratio = convertQuantityRatio(value, from, to);
  if (!ratio) return null;
  const scale = 1_000_000n;
  const result = (ratio.numerator * scale + ratio.denominator / 2n) / ratio.denominator;
  const whole = result / scale,
    fraction = (result % scale).toString().padStart(6, "0").replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole.toString();
}
