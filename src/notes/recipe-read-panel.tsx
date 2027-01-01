import type { CostInput } from "./recipe-costs";
import { RecipeCostCell, RecipeCostExtras, RecipeCostFooter } from "./recipe-cost-view";
import { displayLineCost, recipeCost } from "./use-recipe-costs";
import {
  unitLabel,
  yieldLabel,
  type NotesBusiness,
  type RecipeExtra,
  type RecipeRecord,
} from "./notes-model";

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
  const cost = canReadCosts
    ? recipeCost({ recipe, business, inputs: costInputs, manualPrices, extras })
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
