import { useState, type FormEvent, type ReactNode } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { IngredientSource, RecipeDraft, RecipeRecord } from "./notes-model";
import { RecipeFields } from "./recipe-fields";
import { useRecipeForm } from "./use-recipe-form";

export function SideComposer({
  baseRecipe,
  sources,
  online,
  working,
  onSaveNote,
  onSaveRecipe,
  onRecipeModeChange,
  onCancel,
  children,
}: {
  baseRecipe: RecipeRecord | null;
  sources: IngredientSource[];
  online: boolean;
  working: boolean;
  onSaveNote: (title: string, body: string) => void;
  onSaveRecipe: (draft: RecipeDraft) => void;
  onRecipeModeChange: (isRecipeMode: boolean) => void;
  onCancel?: () => void;
  children?: ReactNode;
}) {
  const [isRecipe, setIsRecipe] = useState(Boolean(baseRecipe));
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const form = useRecipeForm(baseRecipe);

  function switchToRecipe() {
    setIsRecipe(true);
    form.set({
      name: form.fields.name || title,
      description: form.fields.description || body,
    });
    onRecipeModeChange(true);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!online) return;
    if (!isRecipe) {
      onSaveNote(title.trim(), body.trim());
      setTitle("");
      setBody("");
      return;
    }
    onSaveRecipe(form.draft());
  }

  return (
    <div>
      <h2 className="mb-3 font-serif text-[1.5rem] leading-tight font-normal tracking-[-0.02em]">
        {isRecipe ? (baseRecipe ? "Editar receta" : "Receta nueva") : "Apunte general"}
      </h2>
      <form onSubmit={submit} className="grid gap-3.5">
        {!isRecipe ? (
          <FieldGroup className="grid gap-3.5">
            <Field>
              <FieldLabel htmlFor="note-title">Título</FieldLabel>
              <Input
                id="note-title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={120}
                required
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="note-body">Contenido</FieldLabel>
              <textarea
                id="note-body"
                className="min-h-24 w-full rounded-md border border-input bg-transparent px-3 py-2 text-[0.9375rem]"
                value={body}
                onChange={(event) => setBody(event.target.value)}
                maxLength={10000}
                required
              />
            </Field>
            <button
              type="button"
              className="inline-flex w-fit items-center gap-1.5 py-1 text-[0.8125rem] font-semibold text-muted-foreground underline decoration-border underline-offset-[3px] hover:text-foreground"
              onClick={switchToRecipe}
            >
              <Plus size={14} aria-hidden="true" /> Añadir ingredientes
            </button>
            {!online && (
              <p className="text-[0.8125rem] text-warn">
                Guardar necesita conexión. Notas no guarda borradores en este celular.
              </p>
            )}
            <Button type="submit" disabled={working || !online}>
              Guardar apunte
            </Button>
            <p className="text-[0.8125rem] text-muted-foreground">
              Sin ingredientes es un apunte: no se edita ni se borra después.
            </p>
          </FieldGroup>
        ) : (
          <RecipeFields
            idPrefix="panel"
            form={form}
            sources={sources}
            online={online}
            working={working}
            helperText={
              baseRecipe
                ? `Guardar crea la versión v${baseRecipe.version + 1} y conserva las anteriores. No registra producción.`
                : "Guardar crea la versión v1. No registra producción."
            }
            onCancel={onCancel}
          />
        )}
      </form>
      {children}
    </div>
  );
}
