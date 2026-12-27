import { useState } from "react";
import { Package, Plus, Search } from "lucide-react";
import { Section, State } from "@/business/Page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { InventoryItemSnapshot } from "./storage";

type Filter = "all" | "out" | "inStock";
type Props = {
  items: InventoryItemSnapshot[];
  pendingCount: number;
  online: boolean;
  selectedId?: string | null;
  onInspect: (itemId: string) => void;
  onReplenish?: (itemId: string) => void;
};

const filters = {
  all: "Todos",
  out: "Por reponer",
  inStock: "Con existencias",
} satisfies Record<Filter, string>;

function normalizeName(name: string) {
  return name
    .trim()
    .toLocaleLowerCase("es")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "");
}

function StockGroup({
  items,
  needsStock,
  online,
  selectedId,
  onInspect,
  onReplenish,
}: Pick<Props, "items" | "online" | "selectedId" | "onInspect" | "onReplenish"> & {
  needsStock: boolean;
}) {
  if (!items.length) return null;
  return (
    <section className="grid gap-1.5" aria-label={needsStock ? "Por reponer" : "Con existencias"}>
      <div className="flex items-baseline gap-2">
        <h3 className="text-[0.8125rem] text-muted-foreground">
          {needsStock ? "Por reponer" : "Con existencias"}
        </h3>
        <span className="text-[0.75rem] text-faint tabular-nums">{items.length}</span>
      </div>
      <ul>
        {items.map((item) => {
          const selected = selectedId === item.id;
          return (
            <li
              key={item.id}
              className={`border-t border-border transition-colors ${
                selected ? "-mx-3 rounded-md bg-muted px-3" : ""
              }`}
            >
              <div className="grid min-h-12 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 py-2">
                <button
                  className="min-h-10 text-left font-medium text-foreground wrap-anywhere hover:underline hover:underline-offset-[3px]"
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onInspect(item.id)}
                >
                  {item.name}
                </button>
                <span
                  className={`text-right font-medium whitespace-nowrap tabular-nums ${
                    needsStock ? "text-warn" : "text-foreground"
                  }`}
                >
                  {item.quantity_on_hand} {item.base_unit}
                </span>
                <p className="text-[0.75rem] text-muted-foreground">
                  <small className="mr-1.5 text-faint">
                    {online ? "Saldo confirmado" : "Último saldo confirmado"}
                  </small>
                  <span>
                    {item.item_kind === "ingredient" ? "Ingrediente" : "Producto terminado"} ·{" "}
                    <strong>
                      {item.quantity_on_hand} {item.base_unit}
                    </strong>
                  </span>
                </p>
                <div className="flex items-center justify-end gap-2">
                  {needsStock && (
                    <State tone="warn" className="text-[0.75rem]">
                      Sin existencias
                    </State>
                  )}
                  {needsStock && onReplenish && (
                    <Button
                      variant="outline"
                      size="sm"
                      type="button"
                      aria-label={`Reponer ${item.name}`}
                      onClick={() => onReplenish(item.id)}
                    >
                      <Plus data-icon="inline-start" aria-hidden="true" /> Reponer
                    </Button>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function ReplenishmentSummary({
  outCount,
  activeCount,
  pendingCount,
}: {
  outCount: number;
  activeCount: number;
  pendingCount: number;
}) {
  return (
    <section
      className="mb-6 grid gap-2 rounded-lg border border-border bg-card p-4"
      aria-labelledby="inventory-replenishment-title"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-[0.8125rem] text-muted-foreground">Abastecimiento</p>
        {pendingCount > 0 ? (
          <a
            className="text-[0.8125rem] font-semibold text-foreground underline decoration-border underline-offset-[3px] hover:decoration-foreground"
            href="#entradas-pendientes"
          >
            {pendingCount} por sincronizar
          </a>
        ) : (
          <State tone="ok">Sin entradas pendientes</State>
        )}
      </div>
      <h2
        id="inventory-replenishment-title"
        className="font-serif text-[1.375rem] leading-tight font-normal tracking-[-0.01em]"
      >
        {outCount
          ? `${outCount} ${outCount === 1 ? "artículo" : "artículos"} por reponer`
          : activeCount
            ? "No hay artículos agotados"
            : "Todavía no hay existencias"}
      </h2>
      <p className="text-[0.8125rem] text-muted-foreground">
        {outCount
          ? "Estos artículos tienen saldo confirmado en cero."
          : activeCount
            ? "Todos los artículos activos tienen saldo confirmado mayor que cero."
            : "Añade un artículo al catálogo para empezar a registrar existencias."}
      </p>
    </section>
  );
}

function emptyMessage(hasItems: boolean, search: string, filter: Filter) {
  if (!hasItems) return "Aún no hay artículos controlados.";
  if (search) return "No encontramos artículos con estos filtros.";
  return filter === "out" ? "No hay artículos por reponer." : "No hay artículos con existencias.";
}

export function InventoryStock({
  items,
  pendingCount,
  online,
  selectedId,
  onInspect,
  onReplenish,
}: Props) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const activeItems = items.filter((item) => item.active);
  const outCount = activeItems.filter((item) => item.quantity_on_hand === 0).length;
  const search = normalizeName(query);
  const visible = activeItems.filter((item) => normalizeName(item.name).includes(search));
  const out = filter === "inStock" ? [] : visible.filter((item) => item.quantity_on_hand === 0);
  const inStock = filter === "out" ? [] : visible.filter((item) => item.quantity_on_hand > 0);
  const shown = out.length + inStock.length;

  return (
    <aside aria-label="Saldos">
      <ReplenishmentSummary
        outCount={outCount}
        activeCount={activeItems.length}
        pendingCount={pendingCount}
      />
      <Section
        id="inventory-stock-title"
        title="Existencias"
        count={
          <span aria-live="polite">
            {shown} de {activeItems.length} artículos
          </span>
        }
      >
        <div className="grid gap-3">
          {activeItems.length > 0 && (
            <>
              <label className="relative flex items-center">
                <Search
                  size={16}
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 text-muted-foreground"
                />
                <Input
                  type="search"
                  className="pl-9"
                  aria-label="Buscar artículo"
                  placeholder="Buscar artículo…"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </label>
              <div className="flex flex-wrap gap-1" role="group" aria-label="Estado de existencias">
                {(Object.keys(filters) as Filter[]).map((key) => (
                  <Button
                    key={key}
                    variant="ghost"
                    size="sm"
                    type="button"
                    aria-pressed={key === filter}
                    className="aria-pressed:bg-muted aria-pressed:font-semibold aria-pressed:text-foreground"
                    onClick={() => setFilter(key)}
                  >
                    {filters[key]}
                  </Button>
                ))}
              </div>
            </>
          )}
          {shown ? (
            <div className="grid gap-5">
              <StockGroup
                items={out}
                needsStock
                online={online}
                selectedId={selectedId}
                onInspect={onInspect}
                onReplenish={onReplenish}
              />
              <StockGroup
                items={inStock}
                needsStock={false}
                online={online}
                selectedId={selectedId}
                onInspect={onInspect}
              />
            </div>
          ) : (
            <div className="grid justify-items-center gap-2 border-t border-border py-6 text-center text-[0.8125rem] text-muted-foreground">
              <Package size={22} aria-hidden="true" />
              <p>{emptyMessage(activeItems.length > 0, search, filter)}</p>
              {activeItems.length ? (
                <Button
                  variant="ghost"
                  size="sm"
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setFilter("all");
                  }}
                >
                  Limpiar filtros
                </Button>
              ) : (
                <a
                  className="font-semibold text-foreground underline decoration-border underline-offset-[3px]"
                  href="#catalogo-inventario"
                >
                  Ir al catálogo de Inventario
                </a>
              )}
            </div>
          )}
          {activeItems.length > 0 && (
            <p className="text-[0.8125rem] text-muted-foreground">
              Toca un artículo para ver solo su historial.
            </p>
          )}
        </div>
      </Section>
    </aside>
  );
}
