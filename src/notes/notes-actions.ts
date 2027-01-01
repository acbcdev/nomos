import { confirm, keep } from "@/sync/keep";
import type { NewOperation, Operations } from "@/sync/outbox";
import type { RecipeDraft } from "./notes-model";
import type { NotesView } from "./notes-view";

/** How Notas writes: kept on this device and sent later, or only with the server's answer. */
export type NotesWriter = {
  recordAll: (operations: NewOperation[]) => Promise<string[]>;
  applyNow: <Type extends keyof Operations>(
    type: Type,
    data: Operations[Type],
  ) => Promise<string | null>;
};

export function notesActions(view: NotesView, { recordAll, applyNow }: NotesWriter) {
  return {
    saveNote: (name: string, text: string) =>
      keep(recordAll, [{ type: "note.create", data: { name, text } }], "Apunte guardado."),

    /** Every save is a new version. `id` is the one a new recipe takes. */
    saveRecipe(draft: RecipeDraft, id: string) {
      const data: Operations["recipe.save"] = {
        ...(draft.recipeId && { recipe_id: draft.recipeId }),
        name: draft.name,
        description: draft.description.trim(),
        yield_quantity: draft.yieldQuantity ? Number(draft.yieldQuantity) : null,
        yield_unit: draft.yieldQuantity ? draft.yieldUnit.trim() : null,
        ingredients: draft.ingredients.map((line) => ({
          name: line.name.trim(),
          quantity: Number(line.quantity),
          unit: line.unit.trim(),
          ...(line.inventoryItemId && { inventory_item_id: line.inventoryItemId }),
        })),
      };
      // A product that uses it may make the server say no: better while the form is still open.
      if (draft.recipeId && view.inUse.has(draft.recipeId) && navigator.onLine)
        return confirm(() => applyNow("recipe.save", data), "Receta guardada.");
      return keep(recordAll, [{ id, type: "recipe.save", data }], "Receta guardada.");
    },
  };
}

export type NotesActions = ReturnType<typeof notesActions>;
