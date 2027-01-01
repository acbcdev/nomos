import { beforeEach, expect, test, vi } from "vitest";
import type { PendingOperation } from "@/sync/outbox";
import type { BusinessCopy } from "@/sync/read-business";
import { notesActions } from "./notes-actions";
import { notesView } from "./notes-view";

const line = (version: number, position: number, name: string, item: string | null = null) => ({
  recipe_id: "latte",
  version,
  position,
  name,
  quantity: 18,
  unit: "g",
  inventory_item_id: item,
});
const recipe = (version: number) => ({
  id: "latte",
  version,
  operation_id: `r${version}`,
  name: "Latte",
  description: "",
  yield_quantity: 1,
  yield_unit: "unit",
});
const movement = (id: string, quantity: number, cost: number | null) => ({
  id,
  operation_id: id,
  inventory_item_id: "cafe",
  quantity,
  cost,
});

function copyWith(permissions: string[]) {
  return {
    id: "b1",
    business: { name: "Café", currency: "COP", locale: "es-CO", modules: ["notas", "inventario"] },
    members: [{ user_id: "u1", name: "Ana", permissions }],
    operations: [
      { id: "n1", recorded_at: "2027-01-01T10:00:00Z" },
      { id: "m1", recorded_at: "2027-01-01T11:00:00Z" },
    ],
    notes: [{ id: "n1", operation_id: "n1", name: "Apertura", text: "Encender" }],
    recipes: [recipe(2), recipe(1)],
    recipe_ingredients: [line(1, 0, "Viejo"), line(2, 1, "Leche"), line(2, 0, "Café", "cafe")],
    products: [{ id: "p1", recipe_id: "latte" }],
    inventory_items: [
      { id: "cafe", name: "Café", kind: "ingredient", unit: "g", active: true },
      { id: "vaso", name: "Vaso", kind: "product", unit: "unit", active: true },
    ],
    inventory_movements: [movement("m1", 500, 30_000), movement("m2", -20, null)],
  } as unknown as BusinessCopy;
}
const pending = (id: string, type: string, data: object, error?: string) =>
  ({ id, type, data, error, recordedAt: "2027-01-02T10:00:00Z" }) as unknown as PendingOperation;

const copy = copyWith(["notes.write", "costs.read"]);
const view = (operations: PendingOperation[] = []) => notesView(copy, operations, "u1");

test("muestra la última versión de cada receta, con sus ingredientes en orden", () => {
  expect(view().recipes).toHaveLength(1);
  expect(view().recipes[0]).toMatchObject({
    version: 2,
    ingredients: [{ name: "Café", inventory_item_id: "cafe" }, { name: "Leche" }],
  });
  expect(view().sources.map(({ id }) => id)).toEqual(["cafe"]);
});

test("suma lo guardado sin conexión: un apunte y dos versiones de una receta nueva", () => {
  const ingredients = [{ name: "Té", quantity: 2, unit: "g" }];
  const { notes, recipes } = view([
    pending("n2", "note.create", { name: "Cierre", text: "Apagar" }),
    pending("te", "recipe.save", { name: "Té", ingredients }),
    pending("te2", "recipe.save", { recipe_id: "te", name: "Té frío", ingredients }),
  ]);
  expect(notes.map(({ title }) => title)).toEqual(["Cierre", "Apertura"]);
  expect(recipes.find(({ id }) => id === "te")).toMatchObject({ name: "Té frío", version: 2 });
});

test("lo rechazado no se muestra como guardado: queda por resolver", () => {
  const { notes, rejected } = view([
    pending("n2", "note.create", { name: "X", text: "" }, "Falta"),
  ]);
  expect(notes).toHaveLength(1);
  expect(rejected).toEqual([{ id: "n2", error: "Falta", what: "Apunte «X»" }]);
});

test("solo las compras con precio dan costos, y solo a quien puede verlos", () => {
  expect(view().costInputs).toMatchObject([
    { item_id: "cafe", purchase_amount_minor_units: "30000", quantity_base: "500" },
  ]);
  expect(notesView(copyWith(["notes.write"]), [], "u1").costInputs).toEqual([]);
});

const recordAll = vi.fn(async () => ["id"]);
const applyNow = vi.fn(async () => "La receta necesita rendimiento en unidades");
beforeEach(() => vi.clearAllMocks());
const draft = {
  recipeId: null,
  name: "Latte",
  description: " ",
  yieldQuantity: "",
  yieldUnit: "unit",
  ingredients: [{ id: "1", name: " Café ", quantity: "0.5", unit: "g", inventoryItemId: null }],
};

test("una receta nueva se guarda en el celular; la que usa un producto espera al servidor", async () => {
  const actions = notesActions(view(), { recordAll, applyNow });
  expect(await actions.saveRecipe(draft, "nueva")).toMatchObject({ ok: true });
  expect(recordAll).toHaveBeenCalledWith([
    {
      id: "nueva",
      type: "recipe.save",
      data: {
        name: "Latte",
        description: "",
        yield_quantity: null,
        yield_unit: null,
        ingredients: [{ name: "Café", quantity: 0.5, unit: "g" }],
      },
    },
  ]);
  expect(await actions.saveRecipe({ ...draft, recipeId: "latte" }, "otra")).toEqual({
    ok: false,
    message: "La receta necesita rendimiento en unidades",
  });
  expect(recordAll).toHaveBeenCalledTimes(1);
});
