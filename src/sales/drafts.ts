import {
  currencyScale,
  decimalSeparator,
  formatMinorUnits,
  parseMinorUnits,
} from "@/business/money";
import { ZERO, type SalesContext } from "./sales-model";
import type { ItemDraft } from "./sale-lines";

export const moneyOf = (ctx: SalesContext) => (value: bigint) =>
  formatMinorUnits(value, ctx.business.currency, ctx.business.locale);

export const draftCount = (draft: ItemDraft[]) =>
  draft.reduce((total, line) => total + line.quantity, 0);

/** What a chosen line costs, or null while its typed amount is not a valid one. */
export function lineTotal({ product, quantity, amount }: ItemDraft, ctx: SalesContext) {
  if (product.sale_mode === "quantity") return BigInt(product.price_minor_units) * BigInt(quantity);
  const { currency, locale } = ctx.business;
  const value = parseMinorUnits(amount, currencyScale(currency, locale), decimalSeparator(locale));
  return value !== null && value > ZERO ? value : null;
}

export function draftTotal(draft: ItemDraft[], ctx: SalesContext) {
  let total = ZERO;
  for (const line of draft) {
    const value = lineTotal(line, ctx);
    if (value === null) return null;
    total += value;
  }
  return total;
}
