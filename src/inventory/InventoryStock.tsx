import { useState } from "react";
import {
  ArrowDown,
  ArrowUpRight,
  Check,
  CloudDownload,
  Coffee,
  Package,
  PackagePlus,
  Plus,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { InventoryItemSnapshot } from "./storage";

type Filter = "all" | "out" | "inStock";
type Props = {
  items: InventoryItemSnapshot[];
  pendingCount: number;
  online: boolean;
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
  onInspect,
  onReplenish,
}: Pick<Props, "items" | "online" | "onInspect" | "onReplenish"> & { needsStock: boolean }) {
  if (!items.length) return null;
  const Icon = needsStock ? ArrowDown : Check;
  return (
    <section className="inventory-stock-group" data-replenish={needsStock}>
      <div className="inventory-stock-group-title">
        <Icon size={16} aria-hidden="true" />
        <h3>{needsStock ? "Por reponer" : "Con existencias"}</h3>
        <span>{items.length}</span>
      </div>
      <ul>
        {items.map((item) => {
          const ItemIcon = item.item_kind === "ingredient" ? Coffee : Package;
          return (
            <li className="inventory-stock-row" key={item.id}>
              <button
                className="inventory-stock-item"
                type="button"
                aria-haspopup="dialog"
                onClick={() => onInspect(item.id)}
              >
                <span className="inventory-item-icon" data-kind={item.item_kind}>
                  <ItemIcon size={18} strokeWidth={1.7} aria-hidden="true" />
                </span>
                <strong>{item.name}</strong>
                <ArrowUpRight size={14} className="inventory-item-arrow" aria-hidden="true" />
              </button>
              <p className="inventory-stock-balance">
                <small>{online ? "Saldo confirmado" : "Último saldo confirmado"}</small>
                <span>
                  {item.item_kind === "ingredient" ? "Ingrediente" : "Producto terminado"} ·{" "}
                  <strong>
                    {item.quantity_on_hand} {item.base_unit}
                  </strong>
                </span>
              </p>
              {needsStock && <span className="inventory-out-badge">Sin existencias</span>}
              {needsStock && onReplenish && (
                <Button
                  variant="outline"
                  className="inventory-replenish-button"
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
    <section className="inventory-replenishment" aria-labelledby="inventory-replenishment-title">
      <span className="inventory-replenishment-icon">
        <PackagePlus size={29} strokeWidth={1.55} aria-hidden="true" />
      </span>
      <div>
        <p className="inventory-kicker">Abastecimiento</p>
        <h2 id="inventory-replenishment-title">
          {outCount
            ? `${outCount} ${outCount === 1 ? "artículo" : "artículos"} por reponer`
            : activeCount
              ? "No hay artículos agotados"
              : "Todavía no hay existencias"}
        </h2>
        <p>
          {outCount
            ? "Estos artículos tienen saldo confirmado en cero."
            : activeCount
              ? "Todos los artículos activos tienen saldo confirmado mayor que cero."
              : "Añade un artículo al catálogo para empezar a registrar existencias."}
        </p>
      </div>
      {pendingCount > 0 ? (
        <a className="inventory-pending-link" href="#entradas-pendientes">
          <CloudDownload size={17} aria-hidden="true" /> {pendingCount} por sincronizar{" "}
          <ArrowUpRight size={14} aria-hidden="true" />
        </a>
      ) : (
        <span className="inventory-pending-link" data-quiet>
          <Check size={16} aria-hidden="true" /> Sin entradas pendientes
        </span>
      )}
    </section>
  );
}

function emptyMessage(hasItems: boolean, search: string, filter: Filter) {
  if (!hasItems) return "Aún no hay artículos controlados.";
  if (search) return "No encontramos artículos con estos filtros.";
  return filter === "out" ? "No hay artículos por reponer." : "No hay artículos con existencias.";
}

export function InventoryStock({ items, pendingCount, online, onInspect, onReplenish }: Props) {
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
    <>
      <ReplenishmentSummary
        outCount={outCount}
        activeCount={activeItems.length}
        pendingCount={pendingCount}
      />
      <section className="inventory-stock" aria-labelledby="inventory-stock-title">
        <div className="inventory-stock-tools">
          <div>
            <h2 id="inventory-stock-title">Existencias</h2>
            <p aria-live="polite">
              {shown} de {activeItems.length} artículos
            </p>
          </div>
          {activeItems.length > 0 && (
            <label className="inventory-search">
              <Search size={17} aria-hidden="true" />
              <Input
                type="search"
                aria-label="Buscar artículo"
                placeholder="Buscar artículo…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
          )}
        </div>
        {activeItems.length > 0 && (
          <div className="inventory-stock-filters" role="group" aria-label="Estado de existencias">
            {(Object.keys(filters) as Filter[]).map((key) => (
              <Button
                key={key}
                variant="ghost"
                type="button"
                aria-pressed={key === filter}
                onClick={() => setFilter(key)}
              >
                {filters[key]}
              </Button>
            ))}
          </div>
        )}
        {shown ? (
          <>
            <StockGroup
              items={out}
              needsStock
              online={online}
              onInspect={onInspect}
              onReplenish={onReplenish}
            />
            <StockGroup items={inStock} needsStock={false} online={online} onInspect={onInspect} />
          </>
        ) : (
          <div className="inventory-stock-empty">
            <Package size={23} aria-hidden="true" />
            <p>{emptyMessage(activeItems.length > 0, search, filter)}</p>
            {activeItems.length ? (
              <Button
                variant="ghost"
                type="button"
                onClick={() => {
                  setQuery("");
                  setFilter("all");
                }}
              >
                Limpiar filtros
              </Button>
            ) : (
              <a href="#catalogo-inventario">Ir al catálogo de Inventario</a>
            )}
          </div>
        )}
      </section>
    </>
  );
}
