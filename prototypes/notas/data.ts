import { useState } from "react";
import {
  currencyScale,
  decimalSeparator,
  formatMinorUnits,
  parseMinorUnits,
} from "@/business/money";
import { estimateIngredientCosts, estimateRecipeTotal, type CostInput } from "@/notes/recipe-costs";

// Demo Notas for Café Laurel. Rules kept from production (src/notes/Notes.tsx, RecipeCosts.tsx, migrations):
// - Reading AND writing Notas both need «Operar Notas» (notes.write); there is no read-only role. Costs need
//   «Consultar costos» (costs.read) on top.
// - An apunte is create-only (title ≤ 120, body ≤ 10000): no edit, no delete.
// - Saving a recipe creates a new version; only the current one is listed (no RPC for old versions).
// - A recipe line links to Inventario only by explicit pick; typing a name clears the link. Yield qty+unit go together.
// - Costs: last linked purchase, or a manual price per unit. Manual prices and extras are NOT saved (local state).
// - Notas has no offline queue: saving needs connection.
export type Role = "all" | "notes" | "none" | "empty";
export const roles: readonly [Role, string][] = [
  ["all", "Notas y costos"],
  ["notes", "Solo Notas (sin «Consultar costos»)"],
  ["none", "Sin permiso de Notas"],
  ["empty", "Sin apuntes ni recetas"],
];

export type Note = { id: string; title: string; body: string; at: string };
export type Line = {
  id: string;
  name: string;
  quantity: string;
  unit: string;
  item: string | null;
};
export type Recipe = {
  id: string;
  version: number;
  name: string;
  description: string;
  yieldQty: string;
  yieldUnit: string;
  lines: Line[];
};
export type Draft = Omit<Recipe, "id" | "version"> & { id: string | null };
export type Source = { id: string; name: string; unit: string };
export type Extra = { id: string; concept: string; amount: string };

// Literal name while the rebrand is open: it says what the module holds. The permission still reads «Operar Notas» (production).
export const NAME = "Recetas y apuntes";
export const CURRENCY = "COP";
export const LOCALE = "es-CO";
const scale = currencyScale(CURRENCY, LOCALE);
const separator = decimalSeparator(LOCALE);
export const fmt = (minor: bigint) => formatMinorUnits(minor, CURRENCY, LOCALE);
export const unitsList = ["mg", "g", "kg", "ml", "l", "unit"];

let n = 0;
export const uid = (prefix: string) => `${prefix}-${++n}-${Math.random().toString(36).slice(2, 6)}`;
const line = (name: string, quantity: string, unit: string, item: string | null = null): Line => ({
  id: uid("l"),
  name,
  quantity,
  unit,
  item,
});

export const sources: Source[] = [
  { id: "cafe", name: "Café de la casa", unit: "g" },
  { id: "leche", name: "Leche entera", unit: "ml" },
  { id: "huevo", name: "Huevos", unit: "unit" },
  { id: "almidon", name: "Almidón de yuca", unit: "g" },
  { id: "queso", name: "Queso costeño", unit: "g" },
  { id: "pan", name: "Pan de masa madre", unit: "unit" },
  { id: "aguacate", name: "Aguacate", unit: "unit" },
  { id: "limon", name: "Limón", unit: "unit" },
  { id: "azucar", name: "Azúcar", unit: "g" },
];

// Latest purchase with a known quantity and price per item (list_business_recipe_cost_inputs).
const buy = (item: string, name: string, unit: string, pesos: number, qty: string): CostInput => ({
  item_id: item,
  item_name: name,
  base_unit: unit,
  purchase_amount_minor_units: String(BigInt(pesos) * 10n ** BigInt(scale)),
  quantity_base: qty,
  created_at: "2026-12-04T09:00:00Z",
});
const inputs: CostInput[] = [
  buy("cafe", "Café de la casa", "g", 142000, "5000"),
  buy("leche", "Leche entera", "ml", 62000, "20000"),
  buy("huevo", "Huevos", "unit", 15000, "30"),
  buy("almidon", "Almidón de yuca", "g", 90000, "25000"),
  buy("pan", "Pan de masa madre", "unit", 20000, "20"),
  buy("aguacate", "Aguacate", "unit", 30000, "12"),
  buy("limon", "Limón", "unit", 8000, "20"),
  buy("azucar", "Azúcar", "g", 21000, "5000"),
];

const seedNotes: Note[] = [
  {
    id: "n1",
    title: "Preparar el cold brew",
    body: "Dejar en infusión desde las 17:00 en la nevera. Filtrar a las 7:00, antes de abrir.",
    at: "Ayer 17:05",
  },
  {
    id: "n2",
    title: "Proveedor de panadería",
    body: "Pedir los martes y viernes antes de las 14:00. Contacto: Doña Rosa.\nSi falta masa madre, avisar el día anterior.",
    at: "Lun 7 dic",
  },
  {
    id: "n3",
    title: "Cierre de turno",
    body: "Apagar la máquina de espresso, vaciar la bandeja de hielo y dejar el conteo de caja en el cuaderno.",
    at: "Dom 6 dic",
  },
  {
    id: "n4",
    title: "Idea: promo de tarde",
    body: "Latte + pandebono a precio combinado de 3 a 6 pm. Probar dos semanas y comparar ventas.",
    at: "Vie 4 dic",
  },
  {
    id: "n5",
    title: "Cambiar filtros de agua",
    body: "Cada 3 meses. Último cambio: 30 de noviembre.",
    at: "Lun 30 nov",
  },
];

const seedRecipes = (): Recipe[] => [
  {
    id: "r-cold",
    version: 2,
    name: "Cold brew",
    description: "Infusión en frío de 16 horas. Se sirve con hielo.",
    yieldQty: "5",
    yieldUnit: "l",
    lines: [line("Café de la casa", "1000", "g", "cafe"), line("Agua filtrada", "5", "l")],
  },
  {
    id: "r-latte",
    version: 1,
    name: "Latte",
    description: "",
    yieldQty: "",
    yieldUnit: "",
    lines: [line("Café de la casa", "18", "g", "cafe"), line("Leche entera", "250", "ml", "leche")],
  },
  {
    id: "r-limonada",
    version: 1,
    name: "Limonada de la casa",
    description: "Se licúa con hielo y se cuela.",
    yieldQty: "1",
    yieldUnit: "l",
    lines: [
      line("Limón", "100", "ml", "limon"),
      line("Azúcar", "60", "g", "azucar"),
      line("Agua", "700", "ml"),
    ],
  },
  {
    id: "r-pandebono",
    version: 4,
    name: "Pandebono",
    description: "Hornear a 200 °C durante 18 minutos.",
    yieldQty: "24",
    yieldUnit: "unidades",
    lines: [
      line("Almidón de yuca", "500", "g", "almidon"),
      line("Queso costeño", "400", "g", "queso"),
      line("Huevos", "2", "unit", "huevo"),
    ],
  },
  {
    id: "r-tostada",
    version: 3,
    name: "Tostada de aguacate",
    description: "Pan tostado, aguacate machacado y sal.",
    yieldQty: "1",
    yieldUnit: "porción",
    lines: [
      line("Pan de masa madre", "2", "unit", "pan"),
      line("Aguacate", "0.5", "unit", "aguacate"),
      line("Huevos", "1", "unit", "huevo"),
    ],
  },
];

// Cost of one recipe now: per-line estimate (real production logic) + extras + total (null while incomplete).
export function costOf(recipe: Recipe, manual: Record<string, string>, extras: Extra[]) {
  const lines = estimateIngredientCosts(
    recipe.lines.map((l) => ({
      name: l.name,
      quantity: l.quantity,
      unit: l.unit,
      inventory_item_id: l.item,
    })),
    inputs,
    Object.fromEntries(recipe.lines.map((l, i) => [i, manual[l.id] ?? ""])),
    scale,
    separator,
  );
  // ponytail: a fully blank extra row is ignored (production counts it as incomplete).
  const filled = extras.filter((e) => e.concept.trim() || e.amount.trim());
  const extraMinor = filled.map((e) =>
    e.concept.trim() ? parseMinorUnits(e.amount, scale, separator) : null,
  );
  const missing = lines.filter((l) => l.costMinor === null).length;
  const badExtras = extraMinor.filter((a) => a === null).length;
  const total =
    missing || badExtras
      ? null
      : estimateRecipeTotal(
          lines.map((l) => l.costMinor),
          extraMinor as bigint[],
        );
  return { lines, missing, badExtras, total };
}

export function useNotas(role: Role, online: boolean) {
  const empty = role === "empty";
  const [notes, setNotes] = useState<Note[]>(empty ? [] : seedNotes);
  const [recipes, setRecipes] = useState<Recipe[]>(empty ? [] : seedRecipes());
  const [manual, setManual] = useState<Record<string, string>>({});
  const [extras, setExtras] = useState<Record<string, Extra[]>>({});
  const [notice, setNotice] = useState("");
  return {
    online,
    notes,
    recipes,
    manual,
    extras,
    notice,
    clearNotice: () => setNotice(""),
    setManual: (lineId: string, value: string) => setManual((m) => ({ ...m, [lineId]: value })),
    setExtras: (recipeId: string, list: Extra[]) => setExtras((e) => ({ ...e, [recipeId]: list })),
    cost: (r: Recipe) => costOf(r, manual, extras[r.id] ?? []),
    addNote(title: string, body: string) {
      setNotes((list) => [{ id: uid("n"), title, body, at: "Ahora" }, ...list]);
      setNotice("Apunte guardado.");
    },
    saveRecipe(draft: Draft): string {
      const id = draft.id ?? uid("r");
      const version = (recipes.find((r) => r.id === id)?.version ?? 0) + 1;
      const next: Recipe = { ...draft, id, version };
      setRecipes((list) =>
        [...list.filter((r) => r.id !== id), next].sort((a, b) =>
          a.name.localeCompare(b.name, "es"),
        ),
      );
      setNotice(
        version === 1
          ? "Receta guardada (v1)."
          : `Receta guardada como v${version}. Las versiones anteriores se conservan.`,
      );
      return id;
    },
  };
}
export type Notas = ReturnType<typeof useNotas>;
