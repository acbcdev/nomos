import { useState } from "react";
import type { Product } from "@/business/business-types";
import { Section } from "@/business/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { money, type OrderBusiness } from "./order-model";
import { muted } from "./order-styles";
import { QuantityStepper } from "./quantity-stepper";
import type { OrderDraftForm } from "./use-order-draft";

const FREQUENT = "Frecuentes";
const ALL = "Todos";
const normalize = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

/** The catalog to pick from, by category or by name. */
export function OrderProducts({
  form,
  business,
  frequent,
  onCancel,
}: {
  form: OrderDraftForm;
  business: OrderBusiness;
  frequent: string[];
  onCancel: () => void;
}) {
  const { catalog, lines, quantities, setQuantity } = form;
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState(FREQUENT);
  const price = (product: Product) => money(BigInt(product.price_minor_units), business);
  const categories = [...new Set(catalog.flatMap(({ category }) => (category ? [category] : [])))];
  const groups = [FREQUENT, ...categories, ALL];
  const words = normalize(query).split(/\s+/).filter(Boolean);
  const searching = words.length > 0;
  const results = searching
    ? catalog.filter(({ name }) => words.every((word) => normalize(name).includes(word)))
    : [];
  const ranked = frequent.flatMap((id) => catalog.find((product) => product.id === id) ?? []);
  const shown =
    group === ALL
      ? catalog
      : group === FREQUENT
        ? (ranked.length ? ranked : catalog).slice(0, 6)
        : catalog.filter(({ category }) => category === group);

  return (
    <Section
      id="order-products"
      title="Productos"
      count={lines.length ? `${lines.length} en el encargo` : "Ninguno aún"}
      action={
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancelar
        </Button>
      }
    >
      <Input
        type="search"
        autoComplete="off"
        aria-label="Buscar producto"
        placeholder={`Buscar entre ${catalog.length} productos`}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Enter" || !results[0]) return;
          event.preventDefault();
          setQuantity(results[0].id, (quantities[results[0].id] ?? 0) + 1);
        }}
      />
      <div className="my-3 flex flex-wrap gap-1.5" role="group" aria-label="Categoría">
        {groups.map((name) => {
          const chosen = lines.filter(({ product }) => product.category === name).length;
          return (
            <Button
              key={name}
              type="button"
              variant={!searching && group === name ? "secondary" : "ghost"}
              aria-pressed={!searching && group === name}
              onClick={() => {
                setQuery("");
                setGroup(name);
              }}
            >
              {name}
              {chosen > 0 && ` · ${chosen}`}
            </Button>
          );
        })}
      </div>
      {searching ? (
        results.length ? (
          <ul>
            {results.map((product) => (
              <li
                key={product.id}
                className="flex items-center justify-between gap-3 border-t border-border py-2"
              >
                <span className="min-w-0 wrap-anywhere">
                  {product.name}
                  <small className={`block ${muted}`}>{price(product)}</small>
                </span>
                <QuantityStepper product={product} form={form} />
              </li>
            ))}
          </ul>
        ) : (
          <p className={muted}>Nada coincide con «{query.trim()}».</p>
        )
      ) : (
        <div className="grid grid-cols-2 gap-2 min-[640px]:grid-cols-3">
          {shown.map((product) => (
            <button
              key={product.id}
              type="button"
              aria-label={`Agregar ${product.name}, ${price(product)}`}
              onClick={() => setQuantity(product.id, (quantities[product.id] ?? 0) + 1)}
              className="relative grid min-h-20 content-between gap-2 rounded-lg border border-border bg-card p-3 text-left transition-colors hover:bg-muted"
            >
              <span className="text-[0.875rem] font-medium wrap-anywhere">{product.name}</span>
              <small className="text-muted-foreground tabular-nums">{price(product)}</small>
              {quantities[product.id] > 0 && (
                <b
                  aria-hidden="true"
                  className="absolute top-2 right-2 rounded-full bg-primary px-2 text-[0.75rem] text-primary-foreground"
                >
                  {quantities[product.id]}
                </b>
              )}
            </button>
          ))}
        </div>
      )}
    </Section>
  );
}
