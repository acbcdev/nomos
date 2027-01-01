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
