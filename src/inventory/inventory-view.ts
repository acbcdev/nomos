import type { Json } from "@/backend/schema";
import type { Operations, PendingOperation } from "@/sync/outbox";
import type { BusinessCopy } from "@/sync/read-business";
import type { InventoryItem, InventoryMovement, Returnable } from "./inventory-model";
import { convertQuantity, type InventoryUnit } from "./units";

const dataOf = <Type extends keyof Operations>(operation: PendingOperation) =>
  operation.data as Operations[Type];

/** In the unit the item is counted in, rounded as the server does. */
const inUnitOf = (item: { unit: InventoryUnit }, quantity: number, unit = item.unit) =>
  Number(convertQuantity(String(quantity), unit, item.unit) ?? quantity);

type Entry = InventoryMovement & { packageContent: number | null; accountItemId: string | null };

/** Items and movements, with what this member has not synced yet. */
function stock(copy: BusinessCopy, pending: PendingOperation[]) {
  const recordedAt = new Map(copy.operations.map(({ id, recorded_at }) => [id, recorded_at]));
  const items = new Map(
    copy.inventory_items.map((item) => [
      item.id,
      {
        id: item.id,
        name: item.name,
        kind: item.kind as InventoryItem["kind"],
        unit: item.unit as InventoryUnit,
        productId: item.product_id,
        active: item.active,
      },
    ]),
  );
  const movements: Entry[] = copy.inventory_movements.map((movement) => ({
    id: movement.id,
    itemId: movement.inventory_item_id,
    type: movement.type as InventoryMovement["type"],
    quantity: movement.quantity,
    cost: movement.cost,
    reason: movement.reason ?? "",
    expenseId: movement.expense_id,
    recordedAt: recordedAt.get(movement.operation_id) ?? "",
    pending: false,
    packageContent: movement.package_content,
    accountItemId: movement.account_item_id,
  }));
  const known = new Set(copy.inventory_movements.map(({ operation_id }) => operation_id));
  for (const operation of pending) {
    const { id, type, recordedAt: at, error } = operation;
    if (error || known.has(id)) continue;
    const base = {
      id,
      cost: null,
      reason: "",
      expenseId: null,
      recordedAt: at,
      pending: true,
      packageContent: null,
      accountItemId: null,
    };
    if (type === "inventory.entry") {
      const data = dataOf<"inventory.entry">(operation);
      const item = items.get(data.inventory_item_id);
      if (!item) continue;
      const content = inUnitOf(
        item,
        data.package_content ?? data.quantity ?? 0,
        data.unit as InventoryUnit | undefined,
      );
      movements.push({
        ...base,
        itemId: item.id,
        type: data.type,
        quantity: content * (data.package_quantity ?? 1),
        cost: data.cost ?? null,
        packageContent: data.package_quantity ? content : null,
      });
    }
    if (type === "inventory.adjust") {
      const data = dataOf<"inventory.adjust">(operation);
      // A count is measured against what the server has, so it is never kept for later.
      if (data.type === "count") continue;
      movements.push({
        ...base,
        itemId: data.inventory_item_id,
        type: data.type,
        quantity: data.type === "loss" ? -data.quantity : data.quantity,
        reason: data.reason,
        accountItemId: data.account_item_id ?? null,
      });
    }
  }
  movements.sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));

  const total = new Map<string, number>();
  const lastPackage = new Map<string, number>();
  for (const { itemId, quantity, packageContent } of movements) {
    total.set(itemId, (total.get(itemId) ?? 0) + quantity);
    if (packageContent && !lastPackage.has(itemId)) lastPackage.set(itemId, packageContent);
  }
  return {
    movements,
    items: [...items.values()]
      .map(
        (item): InventoryItem => ({
          ...item,
          // Six decimals, as they are stored: adding floats leaves crumbs.
          quantity: Number((total.get(item.id) ?? 0).toFixed(6)),
          lastPackage: lastPackage.get(item.id) ?? null,
        }),
      )
      .toSorted((a, b) => a.name.localeCompare(b.name)),
  };
}

function returnableFrom(copy: BusinessCopy, items: InventoryItem[], movements: Entry[]) {
  const controlled = new Set(items.flatMap(({ active, productId }) => (active ? productId : [])));
  const recordedAt = new Map(copy.operations.map(({ id, recorded_at }) => [id, recorded_at]));
  const at = (id: string | null) => recordedAt.get(id!) ?? "";
  return copy.account_items
    .filter((line) => line.delivered_quantity! > 0 && controlled.has(line.product_id))
    .toSorted((a, b) => at(b.operation_id).localeCompare(at(a.operation_id)))
    .map((line): Returnable => {
      const returned = movements
        .filter(({ type, accountItemId }) => type === "return" && accountItemId === line.id)
        .reduce((sum, { quantity }) => sum + quantity, 0);
      const account = copy.accounts.find(({ id }) => id === line.account_id)?.name;
      const quantity = line.delivered_quantity! - returned;
      return {
        id: line.id!,
        productId: line.product_id!,
        label: `${account ?? "Cuenta"} · ${quantity} × ${line.name}`,
        quantity,
      };
    })
    .filter(({ quantity }) => quantity > 0)
    .slice(0, 50);
}

/** Everything Inventario shows, from the copy on this device plus what this member has not synced. */
export function inventoryView(copy: BusinessCopy, pending: PendingOperation[], userId: string) {
  const raw = copy.business;
  const me = copy.members.find((entry) => entry.user_id === userId);
  const permissions: Record<string, boolean> = Object.fromEntries(
    (me?.permissions ?? []).map((id) => [id, true]),
  );
  const { items, movements } = stock(copy, pending);
  const nameOf = (id: string) => items.find((item) => item.id === id)?.name ?? "un artículo";

  const recipes = new Map<string, BusinessCopy["recipes"][number]>();
  for (const recipe of copy.recipes)
    if (recipe.version > (recipes.get(recipe.id)?.version ?? 0)) recipes.set(recipe.id, recipe);
  const sold = copy.products
    .filter(({ active, sale_mode }) => active && sale_mode === "quantity")
    .toSorted((a, b) => a.name.localeCompare(b.name));
  const controlled = new Set(items.flatMap(({ active, productId }) => (active ? productId : [])));
  const seesExpenses = raw.modules.includes("gastos") && Boolean(permissions["expenses.write"]);
  const linked = new Set(movements.map(({ expenseId }) => expenseId));

  return {
    business: {
      id: copy.id,
      name: raw.name,
      accent: raw.accent,
      currency: raw.currency,
      locale: raw.locale,
      time_zone: raw.time_zone,
      enabled_modules: raw.modules,
    },
    permissions,
    operator: me?.name ?? me?.email ?? null,
    canAdjust: Boolean(permissions["inventory.adjust"]),
    items,
    movements: movements as InventoryMovement[],
    returnable: returnableFrom(copy, items, movements),
    /** Products that can start keeping their own stock. */
    uncontrolled: sold
      .filter(({ id, recipe_id }) => !recipe_id && !controlled.has(id))
      .map(({ id, name }) => ({ id, name })),
    /** Products that can take their ingredients from a recipe, and the one they use. */
    prepared: sold
      .filter(({ id }) => !controlled.has(id))
      .map(({ id, name, recipe_id }) => ({ id, name, recipeId: recipe_id })),
    /** Only a recipe that says how many units it makes can be taken from stock. */
    recipes: [...recipes.values()]
      .filter(({ yield_unit }) => yield_unit === "unit")
      .map(({ id, name, yield_quantity }) => ({ id, name, yield: yield_quantity! }))
      .toSorted((a, b) => a.name.localeCompare(b.name)),
    unlinkedExpenses: seesExpenses
      ? copy.expenses
          .filter(({ id }) => !linked.has(id))
          .map(({ id, description, amount }) => ({ id, description, amount }))
      : [],
    linkedExpenses: seesExpenses
      ? movements.flatMap(({ id, itemId, expenseId }) => {
          const expense = copy.expenses.find((entry) => entry.id === expenseId);
          return expense
            ? [
                {
                  id,
                  item: nameOf(itemId),
                  description: expense.description,
                  amount: expense.amount,
                },
              ]
            : [];
        })
      : [],
    /** What the server did not take, in words: it stays until someone discards it. */
    rejected: pending.flatMap(({ id, type, data, error }) => {
      if (!error || (type !== "inventory.entry" && type !== "inventory.adjust")) return [];
      const { inventory_item_id } = data as unknown as { [key: string]: Json };
      const what = type === "inventory.entry" ? "Entrada" : "Ajuste";
      return [{ id, error, what: `${what} de ${nameOf(String(inventory_item_id))}` }];
    }),
    unsent: pending.filter(({ sent, error }) => !sent && !error).length,
  };
}

export type InventoryView = ReturnType<typeof inventoryView>;
