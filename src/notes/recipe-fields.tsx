import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { UNITS_SUGGESTIONS, type IngredientSource } from "./notes-model";
import type { RecipeForm } from "./use-recipe-form";

export function RecipeFields({
  form,
  sources,
  working,
  onCancel,
  helperText,
  idPrefix,
}: {
  form: RecipeForm;
  sources: IngredientSource[];
  working: boolean;
  onCancel?: () => void;
  helperText?: string;
  idPrefix: string;
}) {
  const { name, description, yieldQuantity, yieldUnit, ingredients } = form.fields;
  return (
    <FieldGroup className="grid gap-3.5">
      <Field>
        <FieldLabel htmlFor={`${idPrefix}-recipe-name`}>Nombre de la receta</FieldLabel>
        <Input
          id={`${idPrefix}-recipe-name`}
          value={name}
          onChange={(event) => form.set({ name: event.target.value })}
          maxLength={120}
          required
        />
      </Field>
      <Field>
        <FieldLabel htmlFor={`${idPrefix}-recipe-description`}>Descripción (opcional)</FieldLabel>
        <textarea
          id={`${idPrefix}-recipe-description`}
          className="min-h-20 w-full rounded-md border border-input bg-transparent px-3 py-2 text-[0.9375rem]"
          value={description}
          onChange={(event) => form.set({ description: event.target.value })}
          maxLength={2000}
        />
      </Field>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field>
          <FieldLabel htmlFor={`${idPrefix}-recipe-yield`}>Cuánto rinde (opcional)</FieldLabel>
          <Input
            id={`${idPrefix}-recipe-yield`}
            type="number"
            min="0.000001"
            step="any"
            value={yieldQuantity}
            onChange={(event) =>
              // In units it can be linked to a product in Inventario.
              form.set({ yieldQuantity: event.target.value, yieldUnit: yieldUnit || "unit" })
            }
          />
        </Field>
        {yieldQuantity ? (
          <Field>
            <FieldLabel htmlFor={`${idPrefix}-recipe-yield-unit`}>
              Unidad (unit = unidades)
            </FieldLabel>
            <Input
              id={`${idPrefix}-recipe-yield-unit`}
              list={`${idPrefix}-units-list`}
              value={yieldUnit}
              onChange={(event) => form.set({ yieldUnit: event.target.value })}
              maxLength={20}
              placeholder="unit, l, porciones…"
              required
            />
          </Field>
        ) : null}
      </div>
      <fieldset className="min-w-0 border-0 p-0">
        <legend className="mb-2 text-[0.875rem] font-semibold">Ingredientes</legend>
        <datalist id={`${idPrefix}-units-list`}>
          {UNITS_SUGGESTIONS.map((unit) => (
            <option key={unit} value={unit} />
          ))}
        </datalist>
        <ul className="grid gap-3">
          {ingredients.map((line, index) => (
            <li
              key={line.id}
              className="grid gap-2 border-t border-border pt-3 first:border-t-0 first:pt-0"
            >
              {sources.length > 0 && (
                <Field>
                  <FieldLabel htmlFor={`${idPrefix}-source-${index}`}>Del inventario</FieldLabel>
                  <select
                    id={`${idPrefix}-source-${index}`}
                    className="h-10 w-full rounded-md border border-input bg-card px-2.5 text-[0.875rem]"
                    value={line.inventoryItemId ?? ""}
                    onChange={(event) => {
                      const source = sources.find((item) => item.id === event.target.value);
                      form.updateIngredient(line.id, {
                        inventoryItemId: source?.id ?? null,
                        name: source?.name ?? line.name,
                        unit: source?.base_unit ?? line.unit,
                      });
                    }}
                  >
                    <option value="">No está en Inventario</option>
                    {sources.map((source) => (
                      <option key={source.id} value={source.id}>
                        {source.name}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
              <div className="grid grid-cols-[minmax(0,1fr)_5rem_auto] items-end gap-2 sm:grid-cols-[minmax(0,1fr)_5.5rem_5rem_auto]">
                <Field className="max-sm:col-span-full">
                  <FieldLabel htmlFor={`${idPrefix}-ingredient-${index}`}>Ingrediente</FieldLabel>
                  <Input
                    id={`${idPrefix}-ingredient-${index}`}
                    value={line.name}
                    onChange={(event) =>
                      form.updateIngredient(line.id, {
                        name: event.target.value,
                        inventoryItemId: null,
                      })
                    }
                    maxLength={120}
                    required
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor={`${idPrefix}-quantity-${index}`}>Cantidad</FieldLabel>
                  <Input
                    id={`${idPrefix}-quantity-${index}`}
                    type="number"
                    min="0.000001"
                    step="any"
                    value={line.quantity}
                    onChange={(event) =>
                      form.updateIngredient(line.id, { quantity: event.target.value })
                    }
                    required
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor={`${idPrefix}-unit-${index}`}>Unidad</FieldLabel>
                  <Input
                    id={`${idPrefix}-unit-${index}`}
                    list={`${idPrefix}-units-list`}
                    value={line.unit}
                    onChange={(event) =>
                      form.updateIngredient(line.id, { unit: event.target.value })
                    }
                    maxLength={20}
                    required
                  />
                </Field>
                <button
                  type="button"
                  aria-label={`Quitar ingrediente ${index + 1}`}
                  disabled={ingredients.length <= 1}
                  className="grid size-11 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-35"
                  onClick={() => form.removeIngredient(line.id)}
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="mt-2 inline-flex items-center gap-1.5 py-1 text-[0.8125rem] font-semibold text-muted-foreground underline decoration-border underline-offset-[3px] hover:text-foreground"
          onClick={form.addIngredient}
        >
          <Plus size={14} aria-hidden="true" /> Añadir ingrediente
        </button>
      </fieldset>
      {helperText && <p className="text-[0.8125rem] text-muted-foreground">{helperText}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={working}>
          Guardar receta
        </Button>
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancelar
          </Button>
        )}
      </div>
    </FieldGroup>
  );
}
