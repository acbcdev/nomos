import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, ItemCard } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import type {
  AdministrationSection,
  InventoryRecipe,
  Product,
  ProductRecipeLink,
} from "./inventory-model";

/** Keeps choices already on screen and pins each new product to its linked recipe. */
function pinRecipeSelections(
  current: Record<string, string>,
  products: Product[],
  links: ProductRecipeLink[],
) {
  return Object.fromEntries(
    products
      .filter((product) => product.sale_mode === "quantity")
      .map((product) => [
        product.id,
        current[product.id] ??
          links.find((link) => link.product_id === product.id)?.recipe_id ??
          "",
      ]),
  );
}

export function ProductRecipes({
  client,
  business,
  products,
  recipes,
  links,
  feedback,
  onSaved,
}: AdministrationSection & {
  products: Product[];
  recipes: InventoryRecipe[];
  links: ProductRecipeLink[];
}) {
  const [selections, setSelections] = useState(() => pinRecipeSelections({}, products, links));
  const [loaded, setLoaded] = useState(products);
  if (loaded !== products) {
    setLoaded(products);
    setSelections((current) => pinRecipeSelections(current, products, links));
  }
  const quantityProducts = products.filter((product) => product.sale_mode === "quantity");
  const unitRecipes = recipes.filter(
    (recipe) => recipe.yield_quantity !== null && recipe.yield_unit === "unit",
  );

  async function saveProductRecipe(productId: string) {
    if (!feedback.online) return;
    await feedback.perform(async () => {
      const result = await client.rpc("save_business_product_recipe_link", {
        p_business_id: business.id,
        p_product_id: productId,
        p_recipe_id: selections[productId] || null,
      });
      if (result.error) throw result.error;
      feedback.confirm(
        "Vínculo de receta guardado. Los próximos pedidos conservarán esta versión al sincronizarse.",
      );
      await onSaved();
    });
  }

  if (!quantityProducts.length) return null;
  return (
    <Card>
      <h2>Recetas para productos preparados</h2>
      <p>
        Vincula una receta guardada con un producto vendido por cantidad. La receta debe tener un
        rendimiento en unidades e ingredientes vinculados con equivalencias compatibles; los precios
        son opcionales.
      </p>
      {quantityProducts.map((product) => {
        const link = links.find((entry) => entry.product_id === product.id);
        return (
          <ItemCard key={product.id}>
            <strong>
              {product.name}
              {link ? ` · ${link.recipe_name} v${link.recipe_version}` : " · sin receta vinculada"}
            </strong>
            <Field>
              <FieldLabel htmlFor={`recipe-link-${product.id}`}>
                Receta para {product.name}
              </FieldLabel>
              <select
                id={`recipe-link-${product.id}`}
                value={selections[product.id] ?? link?.recipe_id ?? ""}
                onChange={(event) =>
                  setSelections((current) => ({ ...current, [product.id]: event.target.value }))
                }
              >
                <option value="">Sin consumo de receta</option>
                {unitRecipes.map((recipe) => (
                  <option key={recipe.id} value={recipe.id}>
                    {recipe.name} · {recipe.yield_quantity} unit · v{recipe.version}
                  </option>
                ))}
              </select>
            </Field>
            <Button
              type="button"
              variant="outline"
              disabled={feedback.working || !feedback.online}
              onClick={() => void saveProductRecipe(product.id)}
            >
              Guardar vínculo
            </Button>
          </ItemCard>
        );
      })}
    </Card>
  );
}
