import { useState } from "react";
import {
  newIngredientLine,
  type IngredientLine,
  type RecipeDraft,
  type RecipeRecord,
} from "./notes-model";

type RecipeFields = Omit<RecipeDraft, "recipeId">;

function fieldsOf(recipe: RecipeRecord | null): RecipeFields {
  if (!recipe)
    return {
      name: "",
      description: "",
      yieldQuantity: "",
      yieldUnit: "",
      ingredients: [newIngredientLine()],
    };
  return {
    name: recipe.name,
    description: recipe.description ?? "",
    yieldQuantity: recipe.yield_quantity == null ? "" : String(recipe.yield_quantity),
    yieldUnit: recipe.yield_unit ?? "",
    ingredients: recipe.ingredients.map((line) => ({
      id: crypto.randomUUID(),
      name: line.name,
      quantity: String(line.quantity),
      unit: line.unit,
      inventoryItemId: line.inventory_item_id,
    })),
  };
}

/** State of the recipe form, blank or filled from the recipe being edited. */
export function useRecipeForm(baseRecipe: RecipeRecord | null = null) {
  const [fields, setFields] = useState(() => fieldsOf(baseRecipe));
  const setIngredients = (next: (lines: IngredientLine[]) => IngredientLine[]) =>
    setFields((current) => ({ ...current, ingredients: next(current.ingredients) }));

  return {
    fields,
    set: (patch: Partial<RecipeFields>) => setFields((current) => ({ ...current, ...patch })),
    updateIngredient: (id: string, patch: Partial<IngredientLine>) =>
      setIngredients((lines) =>
        lines.map((line) => (line.id === id ? { ...line, ...patch } : line)),
      ),
    addIngredient: () => setIngredients((lines) => [...lines, newIngredientLine()]),
    removeIngredient: (id: string) =>
      setIngredients((lines) => lines.filter((line) => line.id !== id)),
    draft: (): RecipeDraft => ({
      ...fields,
      recipeId: baseRecipe?.id ?? null,
      name: fields.name.trim(),
    }),
  };
}

export type RecipeForm = ReturnType<typeof useRecipeForm>;
