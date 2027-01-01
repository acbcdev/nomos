import type { FloorArea } from "@/business/business-types";
import type { NewOperation } from "@/sync/outbox";
import type { BusinessCopy } from "@/sync/read-business";
import type { OtherMethod } from "@/sales/payment-methods";
import { directSaleName, type HomeProduct, type HomeView } from "./home-view";
import type { HomeReviewCase } from "./home-review-cases";

export type ActionResult = { ok: boolean; message: string };

/** How Inicio writes: kept on this device and sent later, or only with the server's answer. */
export type HomeWriter = {
  recordAll: (operations: NewOperation[]) => Promise<string[]>;
  /** Applies in order, reads the business again and returns why it stopped, if it did. */
  applyAll: (operations: NewOperation[]) => Promise<string | null>;
};

export type DirectSaleInput = {
  items: { productId: string; quantity?: number; amountMinor?: string }[];
  receivedMinor: string;
  /** Present when paid by a method other than cash. */
  method?: OtherMethod;
  reference?: string;
};

export function homeActions(view: HomeView, copy: BusinessCopy, writer: HomeWriter) {
  const register = view.cashSummary?.register.id;
  const noCash = { ok: false, message: "Abre la caja primero." };

  async function keep(operations: NewOperation[], message: string): Promise<ActionResult> {
    try {
      const saved = await writer.recordAll(operations);
      if (!saved.length) return { ok: false, message: "Entra a tu negocio para continuar." };
    } catch {
      return { ok: false, message: "No se pudo guardar en este celular." };
    }
    // What is still unsent shows in «Por atender» and in the connection status.
    return { ok: true, message };
  }

  async function confirm(operations: NewOperation[], message: string): Promise<ActionResult> {
    try {
      const error = await writer.applyAll(operations);
      return error ? { ok: false, message: error } : { ok: true, message };
    } catch {
      return { ok: false, message: "No se pudo guardar. Revisa la conexión." };
    }
  }

  return {
    /** Opens the account, charges it and hands everything over: nothing is left open. */
    async collectDirectSale(input: DirectSaleInput): Promise<ActionResult> {
      if (!register) return noCash;
      if (input.method && !navigator.onLine)
        return { ok: false, message: "Sin conexión solo se puede cobrar en efectivo." };
      const account = crypto.randomUUID();
      const payFirst = copy.business.counter_payment_timing === "before_service";
      let total = 0;
      const lines: NewOperation[] = [];
      const deliveries: NewOperation[] = [];
      for (const { productId, quantity, amountMinor } of input.items) {
        const product = view.products.find(({ id }) => id === productId);
        if (!product) return { ok: false, message: "Un producto ya no está en el catálogo." };
        const price = Number(product.price_minor_units);
        const id = crypto.randomUUID();
        total += quantity === undefined ? Number(amountMinor) : price * quantity;
        lines.push({
          id,
          type: "item.add",
          data: {
            account_id: account,
            product_id: productId,
            // What the customer saw, even if the catalog changes before syncing.
            name: product.name,
            price,
            ...(quantity === undefined ? { amount: Number(amountMinor) } : { quantity }),
            delivered: !payFirst,
          },
        });
        if (payFirst) deliveries.push({ type: "item.deliver", data: { account_item_id: id } });
      }
      const exact = copy.business.cash_entry_mode === "exact" || Boolean(input.method);
      return keep(
        [
          {
            id: account,
            type: "account.create",
            data: { name: directSaleName, mode: "counter" },
          },
          ...lines,
          {
            type: "payment.create",
            data: {
              account_id: account,
              cash_register_id: register,
              method: input.method ?? "efectivo",
              amount: total,
              received: exact ? total : Number(input.receivedMinor),
              ...(input.reference && { reference: input.reference }),
            },
          },
          ...deliveries,
        ],
        "Venta directa cobrada.",
      );
    },

    async recordCashMovement(input: {
      direction: "in" | "out";
      amountMinor: string;
      reason: string;
    }): Promise<ActionResult> {
      if (!register) return noCash;
      return keep(
        [
          {
            type: "cash.movement",
            data: {
              cash_register_id: register,
              direction: input.direction,
              amount: Number(input.amountMinor),
              reason: input.reason,
            },
          },
        ],
        "Movimiento de caja registrado.",
      );
    },

    resolveReview: (reviewCase: HomeReviewCase, choiceId: string, reason: string) =>
      keep([reviewCase.resolve(choiceId, reason)], "Caso resuelto."),

    openCash: (amountMinor: string) =>
      confirm(
        [{ type: "cash.open", data: { opening_amount: Number(amountMinor) } }],
        "Caja abierta.",
      ),

    async closeCash(countedMinor: string): Promise<ActionResult> {
      if (!register) return noCash;
      return confirm(
        [
          {
            type: "cash.close",
            data: { cash_register_id: register, counted_amount: Number(countedMinor) },
          },
        ],
        "Caja cerrada.",
      );
    },

    saveProduct: (product: Omit<HomeProduct, "id"> & { id?: string }, active = true) =>
      confirm(
        [
          {
            type: "product.save",
            data: {
              ...(product.id && { product_id: product.id }),
              name: product.name,
              price: Number(product.price_minor_units),
              // Saving without it would erase it.
              category: copy.products.find(({ id }) => id === product.id)?.category,
              sale_mode: product.sale_mode,
              active,
            },
          },
        ],
        active ? "Producto agregado." : "Producto quitado.",
      ),

    /** A new business only has Pedidos, so creating tables also turns Mesas on. */
    createTables(count: number) {
      const modules = copy.business.modules;
      const operations: NewOperation[] = modules.includes("mesas")
        ? []
        : [{ type: "business.save", data: { modules: [...modules, "mesas"] } }];
      return confirm(
        [
          ...operations,
          {
            type: "floor.save",
            data: {
              areas: copy.business.areas as unknown as FloorArea[],
              tables: Array.from({ length: count }, (_, index) => ({
                id: crypto.randomUUID(),
                name: `Mesa ${String(index + 1).padStart(2, "0")}`,
                shape: "cuadrada",
                // Off the plan until someone places it.
                area: null as unknown as string,
                col: null as unknown as number,
                row: null as unknown as number,
              })),
            },
          },
        ],
        "Mesas creadas.",
      );
    },
  };
}

export type HomeActions = ReturnType<typeof homeActions>;
