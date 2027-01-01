import { useState, type FormEvent, type ReactNode } from "react";
import { Plus, X } from "lucide-react";
import { formatMinorUnits } from "@/business/money";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { CostInput } from "./recipe-costs";
import { RecipeCostCell, RecipeCostExtras, RecipeCostFooter } from "./recipe-cost-view";
import { computeRecipeCost, displayLineCost } from "./use-recipe-costs";
import {
  UNITS_SUGGESTIONS,
  formatNoteDate,
  newIngredientLine,
  unitLabel,
  yieldLabel,
  type IngredientLine,
  type IngredientSource,
  type NoteOrRecipeItem,
  type NotesBusiness,
  type RecipeExtra,
  type RecipeRecord,
} from "./notes-model";

export type NotesPanelView =
  | { t: "new"; nonce: number }
  | { t: "item"; kind: "recipe" | "note"; id: string; edit?: boolean };

export type SubmitNoteAction = (action: () => Promise<string>) => Promise<void>;

export function NoteRecipeCard({
  item,
  business,
  costInputs,
  canReadCosts,
  manualPrices,
  extras,
  active,
  onPick,
}: {
  item: NoteOrRecipeItem;
  business: NotesBusiness;
  costInputs: CostInput[];
  canReadCosts: boolean;
  manualPrices: Record<string, string>;
  extras: RecipeExtra[];
  active: boolean;
  onPick: () => void;
}) {
  if (item.kind === "note") {
    return (
      <button
        type="button"
        aria-pressed={active}
        className={`flex w-full flex-col gap-1 rounded-lg border border-border bg-card px-4 py-3.5 text-left transition-colors hover:border-muted-foreground ${
          active ? "border-foreground ring-1 ring-foreground" : ""
        }`}
        onClick={onPick}
      >
        <b className="font-serif text-[1.0625rem] leading-snug font-normal">{item.note.title}</b>
        <span className="line-clamp-3 text-[0.8125rem] leading-relaxed text-muted-foreground">
          {item.note.body}
        </span>
        <small className="mt-1 text-[0.75rem] text-faint">
          {formatNoteDate(item.note.created_at, business.locale, business.time_zone)}
        </small>
      </button>
    );
  }

  const { recipe } = item;
  const manualByIndex = Object.fromEntries(
    recipe.ingredients.map((_, idx) => [idx, manualPrices[`${recipe.id}:${idx}`] ?? ""]),
  );
  const cost = canReadCosts
    ? computeRecipeCost({
        ingredients: recipe.ingredients,
        inputs: costInputs,
        manualByIndex,
        extras,
        currency: business.currency,
        locale: business.locale,
      })
    : null;

  return (
    <button
      type="button"
      aria-pressed={active}
      className={`flex w-full flex-col gap-1 rounded-lg bg-muted/65 px-4 py-3.5 text-left transition-colors hover:bg-muted ${
        active ? "ring-1 ring-foreground" : ""
      }`}
      onClick={onPick}
    >
      <b className="font-serif text-[1.0625rem] leading-snug font-normal">
        {recipe.name} · v{recipe.version}
      </b>
      <span className="line-clamp-3 text-[0.8125rem] leading-relaxed text-muted-foreground">
        {recipe.description || yieldLabel(recipe)}
      </span>
      <span className="mt-2 flex items-center justify-between gap-2 text-[0.75rem]">
        {cost ? (
          <>
            <span
              className="flex gap-1"
              role="img"
              aria-label={`${recipe.ingredients.length - cost.missing} de ${recipe.ingredients.length} ingredientes con precio`}
            >
              {cost.lines.map((line, index) => (
                <i
                  key={index}
                  className={`h-0.5 w-3 rounded-xs ${line.costMinor ? "bg-ok" : "bg-foreground/20"}`}
                />
              ))}
            </span>
            {cost.total !== null ? (
              <span className="font-semibold text-foreground tabular-nums">
                {formatMinorUnits(cost.total, business.currency, business.locale)}
              </span>
            ) : (
              <span className="font-medium text-warn">
                {cost.missing > 0
                  ? `Falta${cost.missing > 1 ? "n" : ""} ${cost.missing}`
                  : "Revisar"}
              </span>
            )}
          </>
        ) : (
          <small className="text-muted-foreground">
            {recipe.ingredients.length}{" "}
            {recipe.ingredients.length === 1 ? "ingrediente" : "ingredientes"}
          </small>
        )}
      </span>
    </button>
  );
}

export function RecipeReadPanel({
  recipe,
  business,
  costInputs,
  canReadCosts,
  costError,
  manualPrices,
  extras,
  onChangeManual,
  onChangeExtras,
  onEdit,
}: {
  recipe: RecipeRecord;
  business: NotesBusiness;
  costInputs: CostInput[];
  canReadCosts: boolean;
  costError?: string;
  manualPrices: Record<string, string>;
  extras: RecipeExtra[];
  onChangeManual: (lineKey: string, value: string) => void;
  onChangeExtras: (next: RecipeExtra[]) => void;
  onEdit: () => void;
}) {
  const manualByIndex = Object.fromEntries(
    recipe.ingredients.map((_, idx) => [idx, manualPrices[`${recipe.id}:${idx}`] ?? ""]),
  );
  const cost = canReadCosts
    ? computeRecipeCost({
        ingredients: recipe.ingredients,
        inputs: costInputs,
        manualByIndex,
        extras,
        currency: business.currency,
        locale: business.locale,
      })
    : null;

  return (
    <article className="grid gap-3">
      <div className="flex items-start justify-between gap-3 pr-7">
        <h2 className="font-serif text-[1.5rem] leading-tight font-normal tracking-[-0.02em] wrap-anywhere">
          {recipe.name}
        </h2>
        <button
          type="button"
          className="shrink-0 text-[0.8125rem] font-semibold text-muted-foreground underline decoration-border underline-offset-[3px] hover:text-foreground"
          onClick={onEdit}
        >
          Editar nueva versión
        </button>
      </div>
      <p className="flex flex-wrap gap-x-4 text-[0.8125rem] text-muted-foreground">
        <span>{yieldLabel(recipe)}</span>
        <span>Versión {recipe.version}</span>
      </p>
      {recipe.description && (
        <p className="text-[0.875rem] text-foreground">{recipe.description}</p>
      )}
      <ul>
        {recipe.ingredients.map((line, index) => {
          const estimate = cost?.lines[index];
          const costMinor = estimate ? displayLineCost(estimate.costMinor) : null;
          return (
            <li
              key={`${line.name}-${index}`}
              className="flex min-h-11 items-center gap-2.5 border-t border-border py-2 text-[0.875rem] first:border-t-0"
            >
              <span className="min-w-16 shrink-0 text-muted-foreground tabular-nums">
                {line.quantity} {unitLabel(line.unit)}
              </span>
              <span className="min-w-0 wrap-anywhere">
                {line.name}
                {line.inventory_item_id && (
                  <small className="block text-[0.75rem] text-muted-foreground">
                    En Inventario
                  </small>
                )}
              </span>
              <span
                className="mt-1.5 min-w-4 flex-1 border-b border-dotted border-foreground/25"
                aria-hidden="true"
              />
              {cost && (
                <RecipeCostCell
                  ingredientName={line.name}
                  unit={line.unit}
                  manualValue={manualPrices[`${recipe.id}:${index}`] ?? ""}
                  source={estimate?.source ?? null}
                  costMinor={costMinor}
                  currency={business.currency}
                  locale={business.locale}
                  onChangeManual={(value) => onChangeManual(`${recipe.id}:${index}`, value)}
                />
              )}
            </li>
          );
        })}
      </ul>
      {cost ? (
        <>
          <RecipeCostExtras
            extras={extras}
            currency={business.currency}
            onChange={onChangeExtras}
          />
          <RecipeCostFooter
            cost={cost}
            hasYield={recipe.yield_quantity !== null}
            currency={business.currency}
            locale={business.locale}
            costError={costError}
          />
        </>
      ) : (
        <p className="text-[0.8125rem] text-muted-foreground">
          Hace falta el permiso «Consultar costos» para ver precios de compra y estimaciones.
        </p>
      )}
      <p className="text-[0.8125rem] text-muted-foreground">
        Las versiones anteriores se conservan.
      </p>
    </article>
  );
}

export function RecipeFieldsBlock({
  name,
  description,
  yieldQuantity,
  yieldUnit,
  ingredients,
  sources,
  online,
  working,
  submitLabel,
  onName,
  onDescription,
  onYieldQuantity,
  onYieldUnit,
  onUpdateIngredient,
  onAddIngredient,
  onRemoveIngredient,
  onCancel,
  helperText,
  idPrefix,
}: {
  name: string;
  description: string;
  yieldQuantity: string;
  yieldUnit: string;
  ingredients: IngredientLine[];
  sources: IngredientSource[];
  online: boolean;
  working: boolean;
  submitLabel: string;
  onName: (value: string) => void;
  onDescription: (value: string) => void;
  onYieldQuantity: (value: string) => void;
  onYieldUnit: (value: string) => void;
  onUpdateIngredient: (id: string, patch: Partial<IngredientLine>) => void;
  onAddIngredient: () => void;
  onRemoveIngredient: (id: string) => void;
  onCancel?: () => void;
  helperText?: string;
  idPrefix: string;
}) {
  return (
    <FieldGroup className="grid gap-3.5">
      <Field>
        <FieldLabel htmlFor={`${idPrefix}-recipe-name`}>Nombre de la receta</FieldLabel>
        <Input
          id={`${idPrefix}-recipe-name`}
          value={name}
          onChange={(event) => onName(event.target.value)}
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
          onChange={(event) => onDescription(event.target.value)}
          maxLength={2000}
        />
      </Field>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field>
          <FieldLabel htmlFor={`${idPrefix}-recipe-yield`}>
            Cantidad resultante (opcional)
          </FieldLabel>
          <Input
            id={`${idPrefix}-recipe-yield`}
            type="number"
            min="0.000001"
            step="any"
            value={yieldQuantity}
            onChange={(event) => onYieldQuantity(event.target.value)}
            placeholder="Puede completarse después"
          />
        </Field>
        {yieldQuantity ? (
          <Field>
            <FieldLabel htmlFor={`${idPrefix}-recipe-yield-unit`}>Unidad del resultado</FieldLabel>
            <Input
              id={`${idPrefix}-recipe-yield-unit`}
              value={yieldUnit}
              onChange={(event) => onYieldUnit(event.target.value)}
              maxLength={20}
              placeholder="porciones, l, unit…"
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
                  <FieldLabel htmlFor={`${idPrefix}-source-${index}`}>
                    Ingrediente conocido (selección explícita)
                  </FieldLabel>
                  <select
                    id={`${idPrefix}-source-${index}`}
                    className="h-10 w-full rounded-md border border-input bg-card px-2.5 text-[0.875rem]"
                    value={line.inventoryItemId ?? ""}
                    onChange={(event) => {
                      const source = sources.find((item) => item.id === event.target.value);
                      onUpdateIngredient(line.id, {
                        inventoryItemId: source?.id ?? null,
                        name: source?.name ?? line.name,
                        unit: source?.base_unit ?? line.unit,
                      });
                    }}
                  >
                    <option value="">Escribir nombre sin vincular</option>
                    {sources.map((source) => (
                      <option key={source.id} value={source.id}>
                        {source.name}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
              <div className="grid grid-cols-[minmax(0,1fr)_5.5rem_5rem_auto] items-end gap-2">
                <Field>
                  <FieldLabel htmlFor={`${idPrefix}-ingredient-${index}`}>
                    Nombre, sin coincidencias automáticas
                  </FieldLabel>
                  <Input
                    id={`${idPrefix}-ingredient-${index}`}
                    value={line.name}
                    onChange={(event) =>
                      onUpdateIngredient(line.id, {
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
                      onUpdateIngredient(line.id, { quantity: event.target.value })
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
                    onChange={(event) => onUpdateIngredient(line.id, { unit: event.target.value })}
                    maxLength={20}
                    required
                  />
                </Field>
                <button
                  type="button"
                  aria-label={`Quitar ingrediente ${index + 1}`}
                  disabled={ingredients.length <= 1}
                  className="grid size-11 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-35"
                  onClick={() => onRemoveIngredient(line.id)}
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
          onClick={onAddIngredient}
        >
          <Plus size={14} aria-hidden="true" /> Añadir ingrediente
        </button>
      </fieldset>
      {helperText && <p className="text-[0.8125rem] text-muted-foreground">{helperText}</p>}
      {!online && (
        <p className="text-[0.8125rem] text-warn">
          Guardar necesita conexión. Notas no guarda borradores en este celular.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={working || !online}>
          {submitLabel}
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

export function UnifiedSideComposer({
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
  onSaveRecipe: (payload: {
    recipeId: string | null;
    name: string;
    description: string;
    yieldQuantity: string;
    yieldUnit: string;
    ingredients: IngredientLine[];
  }) => void;
  onRecipeModeChange: (isRecipeMode: boolean) => void;
  onCancel?: () => void;
  children?: ReactNode;
}) {
  const [isRecipe, setIsRecipe] = useState(Boolean(baseRecipe));
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");

  const [name, setName] = useState(baseRecipe?.name ?? "");
  const [description, setDescription] = useState(baseRecipe?.description ?? "");
  const [yieldQuantity, setYieldQuantity] = useState(
    baseRecipe?.yield_quantity == null ? "" : String(baseRecipe.yield_quantity),
  );
  const [yieldUnit, setYieldUnit] = useState(baseRecipe?.yield_unit ?? "");
  const [ingredients, setIngredients] = useState<IngredientLine[]>(() =>
    baseRecipe
      ? baseRecipe.ingredients.map((line) => ({
          id: crypto.randomUUID(),
          name: line.name,
          quantity: String(line.quantity),
          unit: line.unit,
          inventoryItemId: line.inventory_item_id,
        }))
      : [newIngredientLine()],
  );

  function switchToRecipe() {
    setIsRecipe(true);
    if (title && !name) setName(title);
    if (body && !description) setDescription(body);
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
    onSaveRecipe({
      recipeId: baseRecipe?.id ?? null,
      name: name.trim(),
      description,
      yieldQuantity,
      yieldUnit,
      ingredients,
    });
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
          <RecipeFieldsBlock
            idPrefix="panel"
            name={name}
            description={description}
            yieldQuantity={yieldQuantity}
            yieldUnit={yieldUnit}
            ingredients={ingredients}
            sources={sources}
            online={online}
            working={working}
            submitLabel="Guardar receta"
            helperText={
              baseRecipe
                ? `Guardar crea la versión v${baseRecipe.version + 1} y conserva las anteriores. No registra producción.`
                : "Guardar crea la versión v1. No registra producción."
            }
            onName={setName}
            onDescription={setDescription}
            onYieldQuantity={setYieldQuantity}
            onYieldUnit={setYieldUnit}
            onUpdateIngredient={(id, patch) =>
              setIngredients((current) =>
                current.map((item) => (item.id === id ? { ...item, ...patch } : item)),
              )
            }
            onAddIngredient={() => setIngredients((current) => [...current, newIngredientLine()])}
            onRemoveIngredient={(id) =>
              setIngredients((current) => current.filter((item) => item.id !== id))
            }
            onCancel={onCancel}
          />
        )}
      </form>
      {children}
    </div>
  );
}
