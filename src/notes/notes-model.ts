export type NotesBusiness = {
  id: string;
  name: string;
  enabled_modules: string[];
  currency: string;
  locale: string;
  time_zone?: string;
  accent?: string;
};

export type IngredientLine = {
  id: string;
  name: string;
  quantity: string;
  unit: string;
  inventoryItemId: string | null;
};

export type IngredientSource = {
  id: string;
  name: string;
  base_unit: string;
};

export type RecipeRecord = {
  id: string;
  version: number;
  name: string;
  description: string;
  yield_quantity: number | null;
  yield_unit: string | null;
  ingredients: Array<{
    name: string;
    quantity: string;
    unit: string;
    inventory_item_id: string | null;
  }>;
};

/** What the recipe form sends to be saved; without an id it is a new recipe. */
export type RecipeDraft = {
  recipeId: string | null;
  name: string;
  description: string;
  yieldQuantity: string;
  yieldUnit: string;
  ingredients: IngredientLine[];
};

export type NoteRecord = {
  id: string;
  title: string;
  body: string;
  created_at: string;
};

export type RecipeExtra = {
  id: string;
  description: string;
  amount: string;
};

export function newIngredientLine(): IngredientLine {
  return {
    id: crypto.randomUUID(),
    name: "",
    quantity: "",
    unit: "g",
    inventoryItemId: null,
  };
}

export function unitLabel(unit: string) {
  return unit === "unit" ? "ud." : unit;
}

export function yieldLabel(recipe: Pick<RecipeRecord, "yield_quantity" | "yield_unit">) {
  return recipe.yield_quantity !== null && recipe.yield_unit
    ? `Rinde ${recipe.yield_quantity} ${unitLabel(recipe.yield_unit)}`
    : "Rendimiento no indicado";
}

export function formatNoteDate(iso: string, locale = "es-CO", timeZone?: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  }).format(date);
}

export const UNITS_SUGGESTIONS = ["mg", "g", "kg", "ml", "l", "unit"] as const;

export type NoteOrRecipeItem =
  | { key: string; kind: "recipe"; title: string; recipe: RecipeRecord }
  | { key: string; kind: "note"; title: string; note: NoteRecord };

export function buildNotesItems(
  recipes: RecipeRecord[],
  notes: NoteRecord[],
  query: string,
): NoteOrRecipeItem[] {
  const term = query.trim().toLocaleLowerCase("es");
  const match = (text: string) => !term || text.toLocaleLowerCase("es").includes(term);
  return [
    ...recipes
      .filter((recipe) => match(recipe.name) || recipe.ingredients.some((line) => match(line.name)))
      .map((recipe) => ({
        key: recipe.id,
        kind: "recipe" as const,
        title: recipe.name,
        recipe,
      })),
    ...notes
      .filter((note) => match(note.title) || match(note.body))
      .map((note) => ({
        key: note.id,
        kind: "note" as const,
        title: note.title,
        note,
      })),
  ];
}
