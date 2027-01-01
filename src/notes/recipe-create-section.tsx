import type { FormEvent } from "react";
import { Card } from "@/components/ui/card";
import type { IngredientSource, RecipeDraft } from "./notes-model";
import { RecipeFields } from "./recipe-fields";
import { useRecipeForm } from "./use-recipe-form";

export function RecipeCreateSection({
  sources,
  online,
  working,
  onSaveRecipe,
}: {
  sources: IngredientSource[];
  online: boolean;
  working: boolean;
  onSaveRecipe: (draft: RecipeDraft) => void;
}) {
  const form = useRecipeForm();

  function submit(event: FormEvent) {
    event.preventDefault();
    if (online) onSaveRecipe(form.draft());
  }

  return (
    <Card>
      <h2>Receta nueva</h2>
      <p>
        Las cantidades, unidades y resultado son referencias para consultar y estimar. Guardar no
        crea producción, gasto, reserva ni consumo.
      </p>
      <form onSubmit={submit}>
        <RecipeFields
          idPrefix="create"
          form={form}
          sources={sources}
          online={online}
          working={working}
        />
      </form>
    </Card>
  );
}
