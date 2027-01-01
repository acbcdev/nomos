import type { Operations, PendingOperation } from "@/sync/outbox";
import type { BusinessCopy } from "@/sync/read-business";
import type { NoteRecord, RecipeRecord } from "./notes-model";
import type { CostInput } from "./recipe-costs";

const dataOf = <Type extends keyof Operations>(operation: PendingOperation) =>
  operation.data as Operations[Type];

/** The last version of each recipe. */
function recipesFrom(copy: BusinessCopy) {
  const recipes = new Map<string, RecipeRecord>();
  for (const row of copy.recipes.toSorted((a, b) => a.version - b.version))
    recipes.set(row.id, {
      id: row.id,
      version: row.version,
      name: row.name,
      description: row.description,
      yield_quantity: row.yield_quantity,
      yield_unit: row.yield_unit,
      ingredients: copy.recipe_ingredients
        .filter((line) => line.recipe_id === row.id && line.version === row.version)
        .toSorted((a, b) => a.position - b.position)
        .map(({ name, quantity, unit, inventory_item_id }) => ({
          name,
          quantity: String(quantity),
          unit,
          inventory_item_id,
        })),
    });
  return recipes;
}

/** Everything Notas shows, from the copy on this device plus what this member has not synced. */
export function notesView(copy: BusinessCopy, pending: PendingOperation[], userId: string) {
  const raw = copy.business;
  const me = copy.members.find((entry) => entry.user_id === userId);
  const permissions: Record<string, boolean> = Object.fromEntries(
    (me?.permissions ?? []).map((id) => [id, true]),
  );
  const recordedAt = new Map(copy.operations.map(({ id, recorded_at }) => [id, recorded_at]));
  /** Empty when this member may not read when someone else recorded it. */
  const at = (id: string) => recordedAt.get(id) ?? "";

  const notes: NoteRecord[] = copy.notes.map(({ id, operation_id, name, text }) => ({
    id,
    title: name,
    body: text,
    created_at: at(operation_id),
  }));
  const recipes = recipesFrom(copy);
  const saved = new Set([...copy.notes, ...copy.recipes].map(({ operation_id }) => operation_id));
  for (const operation of pending) {
    const { id, type, error } = operation;
    if (error || saved.has(id)) continue;
    if (type === "note.create") {
      const { name, text } = dataOf<"note.create">(operation);
      notes.push({ id, title: name, body: text, created_at: operation.recordedAt });
    }
    if (type === "recipe.save") {
      const data = dataOf<"recipe.save">(operation);
      const key = data.recipe_id ?? id;
      recipes.set(key, {
        id: key,
        version: (recipes.get(key)?.version ?? 0) + 1,
        name: data.name,
        description: data.description ?? "",
        yield_quantity: data.yield_quantity ?? null,
        yield_unit: data.yield_unit ?? null,
        ingredients: data.ingredients.map((line) => ({
          ...line,
          quantity: String(line.quantity),
          inventory_item_id: line.inventory_item_id ?? null,
        })),
      });
    }
  }

  const canReadCosts = Boolean(permissions["costs.read"]);
  const items = new Map(copy.inventory_items.map((item) => [item.id, item]));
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
    canReadCosts,
    notes: notes.toSorted((a, b) => b.created_at.localeCompare(a.created_at)),
    recipes: [...recipes.values()].toSorted((a, b) => a.name.localeCompare(b.name)),
    /** Recipes a product takes its ingredients from: the server is stricter with them. */
    inUse: new Set(copy.products.flatMap(({ recipe_id }) => recipe_id ?? [])),
    /** Ingredients a recipe line can be linked to. */
    sources: raw.modules.includes("inventario")
      ? [...items.values()]
          .filter(({ kind, active }) => kind === "ingredient" && active)
          .map(({ id, name, unit }) => ({ id, name, base_unit: unit }))
          .toSorted((a, b) => a.name.localeCompare(b.name))
      : [],
    /** What each purchase cost, to estimate recipes. */
    costInputs: canReadCosts
      ? copy.inventory_movements.flatMap((movement): CostInput[] => {
          const item = items.get(movement.inventory_item_id);
          if (!item || movement.cost === null || movement.quantity <= 0) return [];
          return [
            {
              item_id: item.id,
              item_name: item.name,
              base_unit: item.unit,
              purchase_amount_minor_units: String(movement.cost),
              quantity_base: String(movement.quantity),
              created_at: at(movement.operation_id),
            },
          ];
        })
      : [],
    /** What the server did not take, in words: it stays until someone discards it. */
    rejected: pending.flatMap(({ id, type, data, error }) =>
      error && (type === "note.create" || type === "recipe.save")
        ? [
            {
              id,
              error,
              what: `${type === "note.create" ? "Apunte" : "Receta"} «${(data as { name: string }).name}»`,
            },
          ]
        : [],
    ),
    unsent: pending.filter(({ sent, error }) => !sent && !error).length,
  };
}

export type NotesView = ReturnType<typeof notesView>;
