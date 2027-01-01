import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { NoteRecipeCard } from "./note-recipe-card";
import { RecipeReadPanel } from "./recipe-read-panel";
import { SideComposer } from "./side-composer";
import type { CostInput } from "./recipe-costs";
import type { NotesBusiness, RecipeRecord } from "./notes-model";

const business: NotesBusiness = {
  id: "biz-1",
  name: "Café Laurel",
  enabled_modules: ["notas", "inventario"],
  currency: "USD",
  locale: "en-US",
  time_zone: "America/Bogota",
};

const recipe: RecipeRecord = {
  id: "r-1",
  version: 2,
  name: "Masa base",
  description: "Referencia sin producir",
  yield_quantity: 2,
  yield_unit: "kg",
  ingredients: [
    { name: "Harina", quantity: "100", unit: "g", inventory_item_id: "flour" },
    { name: "Sal", quantity: "5", unit: "g", inventory_item_id: null },
  ],
};

const costInputs: CostInput[] = [
  {
    item_id: "flour",
    item_name: "Harina",
    base_unit: "g",
    purchase_amount_minor_units: "3500",
    quantity_base: "2000",
    created_at: "2026-12-10T10:00:00Z",
  },
];

test("NoteRecipeCard muestra segmentos de cobertura y conteo de precios faltantes", () => {
  render(
    <NoteRecipeCard
      item={{ key: recipe.id, kind: "recipe", title: recipe.name, recipe }}
      business={business}
      costInputs={costInputs}
      canReadCosts
      manualPrices={{}}
      extras={[]}
      active={false}
      onPick={() => {}}
    />,
  );
  expect(screen.getByText("Masa base · v2")).toBeVisible();
  expect(screen.getByRole("img", { name: "1 de 2 ingredientes con precio" })).toBeVisible();
  expect(screen.getByText("Falta 1")).toBeVisible();
});

test("RecipeReadPanel permite poner precio manual en línea y sumar adicionales hasta completar estimación", () => {
  const onChangeManual = vi.fn<(k: string, v: string) => void>();
  const { rerender } = render(
    <RecipeReadPanel
      recipe={recipe}
      business={business}
      costInputs={costInputs}
      canReadCosts
      manualPrices={{}}
      extras={[]}
      onChangeManual={onChangeManual}
      onChangeExtras={() => {}}
      onEdit={() => {}}
    />,
  );

  expect(screen.getByText(/Última compra · Harina/)).toBeVisible();
  expect(screen.getByText("Faltan 1")).toBeVisible();

  fireEvent.click(screen.getByRole("button", { name: "Poner precio" }));
  fireEvent.change(screen.getByLabelText("Precio por g de Sal"), { target: { value: "0.10" } });
  expect(onChangeManual).toHaveBeenCalledWith("r-1:1", "0.10");

  rerender(
    <RecipeReadPanel
      recipe={recipe}
      business={business}
      costInputs={costInputs}
      canReadCosts
      manualPrices={{ "r-1:1": "0.10" }}
      extras={[{ id: "x-1", description: "Gas", amount: "0.25" }]}
      onChangeManual={onChangeManual}
      onChangeExtras={() => {}}
      onEdit={() => {}}
    />,
  );
  // 1.75 (Harina) + 0.50 (5g * 0.10) + 0.25 (Gas) = 2.50
  expect(screen.getByText(/Elaboración estimada:/)).toHaveTextContent("$2.50");
});

test("SideComposer convierte un apunte en receta al añadir ingredientes y limpia el vínculo al editar el nombre", () => {
  const onSaveRecipe = vi.fn();
  const onRecipeModeChange = vi.fn<(mode: boolean) => void>();

  render(
    <SideComposer
      baseRecipe={null}
      sources={[{ id: "flour", name: "Harina", base_unit: "g" }]}
      online
      working={false}
      onSaveNote={() => {}}
      onSaveRecipe={onSaveRecipe}
      onRecipeModeChange={onRecipeModeChange}
    />,
  );

  fireEvent.click(screen.getByRole("button", { name: /Añadir ingredientes/ }));
  expect(onRecipeModeChange).toHaveBeenCalledWith(true);

  fireEvent.change(screen.getByLabelText("Nombre de la receta"), { target: { value: "Pan" } });
  fireEvent.change(screen.getByLabelText("Ingrediente conocido (selección explícita)"), {
    target: { value: "flour" },
  });
  expect(screen.getByLabelText("Nombre, sin coincidencias automáticas")).toHaveValue("Harina");

  // Typing clears the explicit inventory link
  fireEvent.change(screen.getByLabelText("Nombre, sin coincidencias automáticas"), {
    target: { value: "Harina integral" },
  });
  expect(screen.getByLabelText("Ingrediente conocido (selección explícita)")).toHaveValue("");

  fireEvent.change(screen.getByLabelText("Cantidad"), { target: { value: "200" } });
  fireEvent.click(screen.getByRole("button", { name: "Guardar receta" }));
  expect(onSaveRecipe).toHaveBeenCalledWith(
    expect.objectContaining({
      name: "Pan",
      ingredients: [expect.objectContaining({ name: "Harina integral", inventoryItemId: null })],
    }),
  );
});
