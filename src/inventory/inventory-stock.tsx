import { useState } from "react";
import { Package, Plus, Search } from "lucide-react";
import { Section } from "@/business/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatQuantity, type InventoryItem } from "./inventory-model";

type Filter = "all" | "out" | "inStock";
type Props = {
  items: InventoryItem[];
  locale: string;
  selectedId?: string | null;
  onInspect: (itemId: string) => void;
  onReplenish: (itemId: string) => void;
  onAddItem: () => void;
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
  locale,
  selectedId,
  onInspect,
  onReplenish,
}: Omit<Props, "onAddItem"> & { needsStock: boolean }) {
  if (!items.length) return null;
  const label = needsStock ? "Por reponer" : "Con existencias";
  return (
    <section className="grid gap-1.5" aria-label={label}>
      <div className="flex items-baseline gap-2">
        <h3 className="text-[0.8125rem] text-muted-foreground">{label}</h3>
        <span className="text-[0.75rem] text-faint tabular-nums">{items.length}</span>
      </div>
      <ul>
        {items.map((item) => {
          const selected = selectedId === item.id;
          return (
            <li
              key={item.id}
              className={`flex items-center gap-2 border-t border-border transition-colors ${
                selected ? "-mx-3 rounded-md bg-muted px-3" : ""
              }`}
            >
              <button
                className="flex min-h-12 min-w-0 flex-1 items-center justify-between gap-3 text-left hover:underline hover:underline-offset-[3px]"
                type="button"
                aria-pressed={selected}
                onClick={() => onInspect(item.id)}
              >
                <span className="min-w-0 font-medium wrap-anywhere">{item.name}</span>{" "}
                <span
                  className={`font-medium whitespace-nowrap tabular-nums ${
                    needsStock ? "text-warn" : "text-foreground"
                  }`}
                >
                  {formatQuantity(item.quantity, item.unit, locale)}
                </span>
              </button>
              {needsStock && (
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
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function emptyMessage(hasItems: boolean, search: string, filter: Filter) {
  if (!hasItems) return "Aún no hay artículos controlados.";
  if (search) return "No encontramos artículos con estos filtros.";
  return filter === "out" ? "No hay artículos por reponer." : "No hay artículos con existencias.";
}

export function InventoryStock({ onAddItem, ...list }: Props) {
  const { items } = list;
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const search = normalizeName(query);
  const visible = items.filter((item) => normalizeName(item.name).includes(search));
  const out = filter === "inStock" ? [] : visible.filter((item) => item.quantity <= 0);
  const inStock = filter === "out" ? [] : visible.filter((item) => item.quantity > 0);
  const shown = out.length + inStock.length;

  return (
    <aside aria-label="Saldos">
      <Section
        id="inventory-stock-title"
        title="Existencias"
        count={
          <span aria-live="polite">
            {shown} de {items.length} artículos
          </span>
        }
      >
        <div className="grid gap-3">
          {items.length > 0 && (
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
              <StockGroup {...list} items={out} needsStock />
              <StockGroup {...list} items={inStock} needsStock={false} />
            </div>
          ) : (
            <div className="grid justify-items-center gap-2 border-t border-border py-6 text-center text-[0.8125rem] text-muted-foreground">
              <Package size={22} aria-hidden="true" />
              <p>{emptyMessage(items.length > 0, search, filter)}</p>
              {items.length ? (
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
                <Button variant="outline" size="sm" type="button" onClick={onAddItem}>
                  Añadir el primer artículo
                </Button>
              )}
            </div>
          )}
          {items.length > 0 && (
            <p className="text-[0.8125rem] text-muted-foreground">
              Toca un artículo para ver solo su historial.
            </p>
          )}
        </div>
      </Section>
    </aside>
  );
}
