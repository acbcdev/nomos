import { parseMinorUnits } from "@/business/money";
import type { Operations } from "@/sync/outbox";
import { ZERO, type Product } from "./sales-model";

/** A product chosen and not saved yet; `amount` is the typed text of a sale by amount. */
export type ItemDraft = { product: Product; quantity: number; amount: string };

type SaleLine = { id: string; type: "item.add"; data: Operations["item.add"]; total: bigint };

/** The operation alone, as the outbox takes it. */
export const withoutTotal = ({ id, type, data }: SaleLine) => ({
  id,
  type,
  data,
});

/** The operations that add these lines to an account, or what is wrong with them. */
export function linesFor(
  account: string,
  lines: ItemDraft[],
  timing: "before_service" | "after_service",
  tracking: boolean,
  { scale, decimalSeparator }: { scale: number; decimalSeparator: string },
): SaleLine[] | string {
  const parsed: SaleLine[] = [];
  for (const { product, quantity, amount } of lines) {
    const price = BigInt(product.price_minor_units);
    const data: Operations["item.add"] = {
      account_id: account,
      product_id: product.id,
      // The name and price the customer saw, even if the catalog changes before syncing.
      name: product.name,
      price: Number(price),
      // Nobody marks deliveries when the business does not track them.
      delivered: !tracking && timing === "after_service",
    };
    let total: bigint;
    if (product.sale_mode === "quantity") {
      if (!Number.isSafeInteger(quantity) || quantity < 1) {
        return "Escribe una cantidad entera mayor que cero.";
      }
      data.quantity = quantity;
      total = price * BigInt(quantity);
    } else {
      const value = parseMinorUnits(amount, scale, decimalSeparator);
      if (value === null || value <= ZERO) {
        return `Escribe un importe válido para ${product.name}.`;
      }
      data.amount = Number(value);
      total = value;
    }
    parsed.push({ id: crypto.randomUUID(), type: "item.add", data, total });
  }
  return parsed;
}
