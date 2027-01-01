import { Card, ItemCard } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import type { InventoryActions } from "./inventory-actions";
import type { Run } from "./inventory-model";
import type { InventoryView } from "./inventory-view";

/** Which recipe each product takes its ingredients from. Choosing one saves it. */
export function ProductRecipes({
  products,
  recipes,
  disabled,
  run,
  onLink,
}: {
  products: InventoryView["prepared"];
  recipes: InventoryView["recipes"];
  disabled: boolean;
  run: Run;
  onLink: InventoryActions["linkRecipe"];
}) {
  if (!products.length) return null;
  return (
    <Card>
      <h2>Recetas de los productos</h2>
      <p>
        Al entregar un producto con receta se descuentan sus ingredientes. La receta debe decir
        cuántas unidades produce y sus ingredientes deben estar en Inventario.
      </p>
      {recipes.length ? (
        products.map(({ id, name, recipeId }) => (
          <ItemCard key={id}>
            <Field>
              <FieldLabel htmlFor={`recipe-${id}`}>{name}</FieldLabel>
              <select
                id={`recipe-${id}`}
                value={recipeId ?? ""}
                disabled={disabled}
                onChange={(event) => {
                  const next = event.target.value || null;
                  void run(() => onLink(id, next));
                }}
              >
                <option value="">Sin receta</option>
                {recipes.map((recipe) => (
                  <option key={recipe.id} value={recipe.id}>
                    {recipe.name} · {recipe.yield} u
                  </option>
                ))}
              </select>
            </Field>
          </ItemCard>
        ))
      ) : (
        <p>Aún no hay recetas que digan cuántas unidades producen.</p>
      )}
    </Card>
  );
}
