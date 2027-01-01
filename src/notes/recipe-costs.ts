import { convertQuantityRatio, type InventoryUnit } from "@/inventory/units";
import { parseMinorUnits, roundCalculatedMinorUnits } from "@/business/money";

export type CostInput = {
  item_id: string;
  item_name: string;
  base_unit: string;
  purchase_amount_minor_units: string;
  quantity_base: string;
  created_at: string;
};
export type CostIngredient = {
  name: string;
  quantity: string;
  unit: string;
  inventory_item_id: string | null;
};
export type ExactCost = { numerator: bigint; denominator: bigint };
export type IngredientEstimate = {
  name: string;
  costMinor: ExactCost | null;
  reason: string | null;
  source: string | null;
};
const scale = 1_000_000n;

function supportedUnit(value: string): value is InventoryUnit {
  return ["mg", "g", "kg", "ml", "l", "unit"].includes(value);
}
function decimalScaled(value: string) {
  const match = value.trim().match(/^(0|[1-9]\d*)(?:\.(\d{1,6}))?$/);
  return match ? BigInt(match[1]!) * scale + BigInt((match[2] ?? "").padEnd(6, "0") || "0") : null;
}
function gcd(left: bigint, right: bigint): bigint {
  while (right !== 0n) [left, right] = [right, left % right];
  return left < 0n ? -left : left;
}
function fraction(numerator: bigint, denominator: bigint): ExactCost {
  const divisor = gcd(numerator, denominator) || 1n;
  return { numerator: numerator / divisor, denominator: denominator / divisor };
}

export function estimateIngredientCosts(
  ingredients: CostIngredient[],
  inputs: CostInput[],
  manualPrices: Record<number, string>,
  currencyScale: number,
  decimalSeparator: string,
): IngredientEstimate[] {
  return ingredients.map((line, index) => {
    const manual = manualPrices[index]?.trim();
    if (manual) {
      const price = parseMinorUnits(manual, currencyScale, decimalSeparator),
        quantity = decimalScaled(line.quantity);
      if (price === null || quantity === null)
        return {
          name: line.name,
          costMinor: null,
          reason: "Precio manual inválido.",
          source: null,
        };
      return {
        name: line.name,
        costMinor: fraction(price * quantity, scale),
        reason: null,
        source: `Precio manual por ${line.unit}`,
      };
    }
    if (line.inventory_item_id) {
      const purchase = inputs
        .filter((input) => input.item_id === line.inventory_item_id)
        .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
      if (!purchase)
        return {
          name: line.name,
          costMinor: null,
          reason: "Sin compra con cantidad y precio conocidos.",
          source: null,
        };
      if (!supportedUnit(line.unit) || !supportedUnit(purchase.base_unit))
        return {
          name: line.name,
          costMinor: null,
          reason: "Unidad no compatible o sin equivalencia.",
          source: null,
        };
      const quantity = convertQuantityRatio(line.quantity, line.unit, purchase.base_unit),
        purchasedScaled = decimalScaled(purchase.quantity_base);
      if (!quantity || purchasedScaled === null || purchasedScaled === 0n)
        return {
          name: line.name,
          costMinor: null,
          reason: "Unidad no compatible; falta una equivalencia.",
          source: null,
        };
      return {
        name: line.name,
        costMinor: fraction(
          BigInt(purchase.purchase_amount_minor_units) * quantity.numerator * scale,
          quantity.denominator * purchasedScaled,
        ),
        reason: null,
        source: ["Última compra", purchase.item_name, purchase.created_at.slice(0, 10)]
          .filter(Boolean)
          .join(" · "),
      };
    }
    return {
      name: line.name,
      costMinor: null,
      reason: "Sin precio manual ni ingrediente vinculado.",
      source: null,
    };
  });
}

export function displayIngredientCost(cost: ExactCost): bigint {
  return roundCalculatedMinorUnits(cost.numerator, cost.denominator);
}

export function estimateRecipeTotal(
  costs: Array<ExactCost | null>,
  additionalCosts: bigint[],
): bigint | null {
  if (costs.some((cost) => cost === null)) return null;
  let numerator = 0n,
    denominator = 1n;
  for (const cost of costs) {
    const value = cost!;
    numerator = numerator * value.denominator + value.numerator * denominator;
    denominator *= value.denominator;
    const divisor = gcd(numerator, denominator) || 1n;
    numerator /= divisor;
    denominator /= divisor;
  }
  for (const amount of additionalCosts) numerator += amount * denominator;
  return roundCalculatedMinorUnits(numerator, denominator);
}
