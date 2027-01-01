import { formatMinorUnits } from "@/business/money";
import type { CostInput } from "./recipe-costs";
import { recipeCost } from "./use-recipe-costs";
import {
  formatNoteDate,
  yieldLabel,
  type NoteOrRecipeItem,
  type NotesBusiness,
  type RecipeExtra,
} from "./notes-model";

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
  const cost = canReadCosts
    ? recipeCost({ recipe, business, inputs: costInputs, manualPrices, extras })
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
