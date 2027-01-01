import { confirm, keep } from "@/sync/keep";
import type { NewOperation, Operations } from "@/sync/outbox";

/** How Inventario writes: kept on this device and sent later, or only with the server's answer. */
export type InventoryWriter = {
  recordAll: (operations: NewOperation[]) => Promise<string[]>;
  applyNow: <Type extends keyof Operations>(
    type: Type,
    data: Operations[Type],
  ) => Promise<string | null>;
};

export function inventoryActions({ recordAll, applyNow }: InventoryWriter) {
  return {
    recordEntry: (data: Operations["inventory.entry"]) =>
      keep(recordAll, [{ type: "inventory.entry", data }], "Entrada registrada."),

    /** A count is compared with what the server has, so it needs the connection. */
    adjust: (data: Operations["inventory.adjust"]) =>
      data.type === "count"
        ? confirm(() => applyNow("inventory.adjust", data), "Conteo registrado.")
        : keep(
            recordAll,
            [{ type: "inventory.adjust", data }],
            data.type === "loss" ? "Merma registrada." : "Devolución física registrada.",
          ),

    addItem: (data: Operations["inventory.item"]) =>
      confirm(() => applyNow("inventory.item", data), `${data.name} ya está en Inventario.`),

    /** Takes effect on what is delivered from now on. */
    linkRecipe: (productId: string, recipeId: string | null) =>
      confirm(
        () => applyNow("product.recipe", { product_id: productId, recipe_id: recipeId }),
        recipeId ? "Receta vinculada." : "El producto ya no consume ingredientes.",
      ),

    linkExpense: (expenseId: string, movementId: string) =>
      confirm(
        () =>
          applyNow("expense.link", { expense_id: expenseId, inventory_movement_id: movementId }),
        "Gasto y entrada vinculados.",
      ),
  };
}

export type InventoryActions = ReturnType<typeof inventoryActions>;
