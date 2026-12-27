import { useState } from "react";
import { Plus, X } from "lucide-react";
import { formatMinorUnits } from "@/business/money";
import { State } from "@/business/Page";
import { Input } from "@/components/ui/input";
import { unitLabel, type RecipeExtra } from "./notes-types";
import type { computeRecipeCost } from "./use-recipe-costs";

export function RecipeCostCell({
  ingredientName,
  unit,
  manualValue,
  source,
  costMinor,
  currency,
  locale,
  onChangeManual,
}: {
  ingredientName: string;
  unit: string;
  manualValue: string;
  source: string | null;
  costMinor: bigint | null;
  currency: string;
  locale: string;
  onChangeManual: (value: string) => void;
}) {
  const [editing, setEditing] = useState(false);

  if (editing) {
    return (
      <input
        autoFocus
        className="h-9 w-28 min-w-0 rounded-md border border-input bg-card px-2.5 text-right text-[0.875rem] tabular-nums"
        inputMode="decimal"
        autoComplete="off"
        aria-label={`Precio por ${unitLabel(unit)} de ${ingredientName || "ingrediente"}`}
        placeholder={`Precio / ${unitLabel(unit)}`}
        value={manualValue}
        onChange={(event) => onChangeManual(event.target.value)}
        onBlur={() => setEditing(false)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            setEditing(false);
          }
        }}
      />
    );
  }

  return (
    <button
      type="button"
      className="grid min-h-9 w-28 shrink-0 content-center justify-items-end rounded-md px-1.5 text-right transition-colors hover:bg-muted/60"
      onClick={() => setEditing(true)}
    >
      {costMinor !== null ? (
        <>
          <span className="text-[0.875rem] font-medium tabular-nums">
            {formatMinorUnits(costMinor, currency, locale)}
          </span>
          {source && (
            <small
              title={source}
              className="block max-w-full truncate text-[0.6875rem] text-muted-foreground"
            >
              {source}
            </small>
          )}
        </>
      ) : (
        <State tone="warn" className="text-[0.8125rem] font-medium">
          Poner precio
        </State>
      )}
    </button>
  );
}

export function RecipeCostExtras({
  extras,
  currency,
  onChange,
}: {
  extras: RecipeExtra[];
  currency: string;
  onChange: (next: RecipeExtra[]) => void;
}) {
  function patch(id: string, next: Partial<RecipeExtra>) {
    onChange(extras.map((item) => (item.id === id ? { ...item, ...next } : item)));
  }

  return (
    <div className="mt-3 grid gap-2">
      {extras.map((extra) => (
        <div
          key={extra.id}
          className="grid grid-cols-[minmax(0,1fr)_7.5rem_auto] items-center gap-2"
        >
          <Input
            aria-label="Concepto del adicional"
            placeholder="Adicional (empaque, gas…)"
            className="h-9 min-h-9!"
            value={extra.description}
            onChange={(event) => patch(extra.id, { description: event.target.value })}
          />
          <Input
            aria-label={`Importe del adicional (${currency})`}
            inputMode="decimal"
            placeholder="Importe"
            className="h-9 min-h-9! tabular-nums"
            value={extra.amount}
            onChange={(event) => patch(extra.id, { amount: event.target.value })}
          />
          <button
            type="button"
            aria-label="Quitar adicional"
            className="grid size-9 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
            onClick={() => onChange(extras.filter((item) => item.id !== extra.id))}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      ))}
      <button
        type="button"
        className="inline-flex w-fit items-center gap-1.5 py-1 text-[0.8125rem] font-semibold text-muted-foreground underline decoration-border underline-offset-[3px] hover:text-foreground"
        onClick={() =>
          onChange([...extras, { id: crypto.randomUUID(), description: "", amount: "" }])
        }
      >
        <Plus size={14} aria-hidden="true" /> Costo adicional
      </button>
    </div>
  );
}

export function RecipeCostFooter({
  cost,
  hasYield,
  currency,
  locale,
  costError,
}: {
  cost: ReturnType<typeof computeRecipeCost>;
  hasYield: boolean;
  currency: string;
  locale: string;
  costError?: string;
}) {
  return (
    <div className="mt-3">
      {costError && (
        <p role="alert" className="mb-2 text-[0.8125rem] text-destructive">
          {costError}
        </p>
      )}
      {cost.total !== null ? (
        <p className="flex items-baseline justify-between gap-3 border-t border-foreground pt-3">
          Elaboración estimada:{" "}
          <b className="font-serif text-[1.875rem] leading-none font-normal tracking-[-0.02em] tabular-nums">
            {formatMinorUnits(cost.total, currency, locale)}
          </b>
        </p>
      ) : (
        <p className="flex items-baseline justify-between gap-3 border-t border-foreground pt-3">
          <span className="text-[0.875rem] text-muted-foreground">Estimación incompleta</span>
          <b className="font-serif text-[1.25rem] font-normal text-warn">
            {cost.missing > 0 ? `Faltan ${cost.missing}` : "Revisar"}
          </b>
        </p>
      )}
      <p className="mt-2 text-[0.8125rem] text-muted-foreground">
        {cost.total === null && cost.missing > 0
          ? "Toca «Poner precio» o vincula el ingrediente a Inventario. "
          : ""}
        Son estimaciones de ingredientes y adicionales; no son el costo real de lo vendido ni la
        ganancia. Los precios manuales y adicionales no se guardan.
        {!hasYield && " Sin rendimiento no se puede dividir por unidad."}
      </p>
    </div>
  );
}
