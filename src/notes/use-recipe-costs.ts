import { useEffect, useState } from "react";
import { createBackendClient, getSession } from "@/backend/client";
import { currencyScale, decimalSeparator, parseMinorUnits } from "@/business/money";
import type { NotesBusiness, RecipeExtra, RecipeRecord } from "./notes-model";
import {
  displayIngredientCost,
  estimateIngredientCosts,
  estimateRecipeTotal,
  type CostIngredient,
  type CostInput,
  type ExactCost,
} from "./recipe-costs";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

export function useRecipeCostInputs(businessId: string | undefined, canReadCosts: boolean) {
  const [inputs, setInputs] = useState<CostInput[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!businessId || !canReadCosts || !url || !key) return;
    let active = true;
    const client = createBackendClient(url, key);
    void getSession(client)
      .then(() => client.rpc("list_business_recipe_cost_inputs", { p_business_id: businessId }))
      .then((result) => {
        if (!active) return;
        if (result.error) setError(result.error.message);
        else {
          setError("");
          setInputs(result.data as CostInput[]);
        }
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "No se pudo cargar costos.");
      });
    return () => {
      active = false;
    };
  }, [businessId, canReadCosts]);

  return { inputs, costError: error };
}

export function computeRecipeCost({
  ingredients,
  inputs,
  manualByIndex,
  extras,
  currency,
  locale,
}: {
  ingredients: CostIngredient[];
  inputs: CostInput[];
  manualByIndex: Record<number, string>;
  extras: RecipeExtra[];
  currency: string;
  locale: string;
}) {
  const scale = currencyScale(currency, locale);
  const separator = decimalSeparator(locale);
  const lines = estimateIngredientCosts(ingredients, inputs, manualByIndex, scale, separator);
  const filledExtras = extras.filter((extra) => extra.description.trim() || extra.amount.trim());
  const extraMinor = filledExtras.map((extra) =>
    extra.description.trim() ? parseMinorUnits(extra.amount, scale, separator) : null,
  );
  const missing = lines.filter((line) => line.costMinor === null).length;
  const badExtras = extraMinor.some((amount) => amount === null);
  const total =
    missing > 0 || badExtras
      ? null
      : estimateRecipeTotal(
          lines.map((line) => line.costMinor),
          extraMinor as bigint[],
        );
  return { lines, missing, badExtras, total };
}

/** Cost of a saved recipe, with the prices typed by hand keyed as `recipeId:line`. */
export function recipeCost({
  recipe,
  business,
  inputs,
  manualPrices,
  extras,
}: {
  recipe: RecipeRecord;
  business: NotesBusiness;
  inputs: CostInput[];
  manualPrices: Record<string, string>;
  extras: RecipeExtra[];
}) {
  return computeRecipeCost({
    ingredients: recipe.ingredients,
    inputs,
    manualByIndex: Object.fromEntries(
      recipe.ingredients.map((_, index) => [index, manualPrices[`${recipe.id}:${index}`] ?? ""]),
    ),
    extras,
    currency: business.currency,
    locale: business.locale,
  });
}

export function displayLineCost(costMinor: ExactCost | null) {
  return costMinor ? displayIngredientCost(costMinor) : null;
}
