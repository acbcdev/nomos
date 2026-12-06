import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { formatMinorUnits, parseMinorUnits, currencyScale } from "@/business/money";
import { createBackendClient, getSessionOrCreateAnonymous } from "@/backend/client";
import {
  displayIngredientCost,
  estimateIngredientCosts,
  estimateRecipeTotal,
  type CostInput,
  type CostIngredient,
} from "./recipe-costs";

type Recipe = {
  id: string;
  version: number;
  name: string;
  yield_quantity: number | null;
  yield_unit: string | null;
  ingredients: CostIngredient[];
};
type Extra = { description: string; amount: string };
const url = import.meta.env.VITE_SUPABASE_URL,
  key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

export function RecipeCosts({
  businessId,
  currency,
  locale,
  recipes,
  canReadCosts,
}: {
  businessId: string;
  currency: string;
  locale: string;
  recipes: Recipe[];
  canReadCosts: boolean;
}) {
  const [inputs, setInputs] = useState<CostInput[]>([]),
    [manual, setManual] = useState<Record<string, string>>({}),
    [extras, setExtras] = useState<Record<string, Extra[]>>({}),
    [error, setError] = useState("");
  useEffect(() => {
    if (!canReadCosts || !url || !key) return;
    let active = true;
    const client = createBackendClient(url, key);
    void getSessionOrCreateAnonymous(client)
      .then(() => client.rpc("list_business_recipe_cost_inputs", { p_business_id: businessId }))
      .then((result) => {
        if (!active) return;
        if (result.error) setError(result.error.message);
        else setInputs(result.data as CostInput[]);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "No se pudo cargar costos.");
      });
    return () => {
      active = false;
    };
  }, [businessId, canReadCosts]);
  const separator =
    new Intl.NumberFormat(locale).formatToParts(1.1).find((part) => part.type === "decimal")
      ?.value ?? ",";
  if (!canReadCosts)
    return (
      <section className="business-card">
        <h2>Costos estimados</h2>
        <p>Hace falta el permiso «Consultar costos» para ver precios de compra y estimaciones.</p>
      </section>
    );
  return (
    <section className="business-card">
      <h2>Costos estimados</h2>
      <p>
        Son estimaciones de ingredientes y conceptos adicionales; no son costo real de lo vendido ni
        ganancia.
      </p>
      {error && <p role="alert">{error}</p>}
      {recipes.map((recipe) => {
        const manualPrices = Object.fromEntries(
          recipe.ingredients.map((_, index) => [index, manual[`${recipe.id}:${index}`] ?? ""]),
        );
        const estimates = estimateIngredientCosts(
          recipe.ingredients,
          inputs,
          manualPrices,
          currencyScale(currency, locale),
          separator,
        );
        const recipeExtras = extras[recipe.id] ?? [];
        const extraMinor = recipeExtras.map((extra) =>
          extra.description.trim()
            ? parseMinorUnits(extra.amount, currencyScale(currency, locale), separator)
            : null,
        );
        const total = extraMinor.some((amount) => amount === null)
          ? null
          : estimateRecipeTotal(
              estimates.map((line) => line.costMinor),
              extraMinor as bigint[],
            );
        return (
          <article className="member-card" key={recipe.id}>
            <h3>
              {recipe.name} · v{recipe.version}
            </h3>
            <p>
              {recipe.yield_quantity
                ? `Rendimiento: ${recipe.yield_quantity} ${recipe.yield_unit}`
                : "Falta rendimiento; el costo total de la receta sí puede consultarse, pero no dividirse por unidad."}
            </p>
            {estimates.map((line, index) => (
              <Field key={index}>
                <FieldLabel htmlFor={`manual-price-${recipe.id}-${index}`}>
                  {line.name}:{" "}
                  {line.costMinor === null
                    ? line.reason
                    : `${formatMinorUnits(displayIngredientCost(line.costMinor), currency, locale)} · ${line.source}`}
                </FieldLabel>
                <Input
                  id={`manual-price-${recipe.id}-${index}`}
                  inputMode="decimal"
                  placeholder={`Precio manual por ${recipe.ingredients[index]?.unit} (${currency}); opcional`}
                  value={manual[`${recipe.id}:${index}`] ?? ""}
                  onChange={(event) =>
                    setManual((current) => ({
                      ...current,
                      [`${recipe.id}:${index}`]: event.target.value,
                    }))
                  }
                />
              </Field>
            ))}
            <h4>Adicionales estimados</h4>
            <FieldGroup>
              {recipeExtras.map((extra, index) => (
                <div className="inline-form" key={index}>
                  <Field>
                    <FieldLabel htmlFor={`extra-label-${recipe.id}-${index}`}>Concepto</FieldLabel>
                    <Input
                      id={`extra-label-${recipe.id}-${index}`}
                      value={extra.description}
                      onChange={(event) =>
                        setExtras((current) => ({
                          ...current,
                          [recipe.id]: recipeExtras.map((item, i) =>
                            i === index ? { ...item, description: event.target.value } : item,
                          ),
                        }))
                      }
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor={`extra-amount-${recipe.id}-${index}`}>
                      Importe ({currency})
                    </FieldLabel>
                    <Input
                      id={`extra-amount-${recipe.id}-${index}`}
                      inputMode="decimal"
                      value={extra.amount}
                      onChange={(event) =>
                        setExtras((current) => ({
                          ...current,
                          [recipe.id]: recipeExtras.map((item, i) =>
                            i === index ? { ...item, amount: event.target.value } : item,
                          ),
                        }))
                      }
                    />
                  </Field>
                </div>
              ))}
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  setExtras((current) => ({
                    ...current,
                    [recipe.id]: [...recipeExtras, { description: "", amount: "" }],
                  }))
                }
              >
                Añadir costo adicional estimado
              </Button>
            </FieldGroup>
            <strong>
              {total === null
                ? "Estimación incompleta"
                : `Elaboración estimada: ${formatMinorUnits(total, currency, locale)}`}
            </strong>
          </article>
        );
      })}
      {!recipes.length && <p>Guarda una receta para estimar sus costos.</p>}
    </section>
  );
}
