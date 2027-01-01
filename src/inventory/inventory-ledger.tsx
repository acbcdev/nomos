import { useEffect, useRef } from "react";
import { formatMinorUnits } from "@/business/money";
import { Section, State } from "@/business/page";
import { Button } from "@/components/ui/button";
import {
  formatQuantity,
  movementNames,
  type InventoryItem,
  type InventoryMovement,
} from "./inventory-model";

export type LedgerBusiness = { currency: string; locale: string; time_zone: string };
type Entry = InventoryMovement & { deliveries: number };

const dayOf = (value: string | Date, timeZone: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date(value));

/** Movements by day, newest first. What sales took from an item in a day is one line. */
function byDay(movements: InventoryMovement[], { time_zone }: LedgerBusiness) {
  const days = new Map<string, Entry[]>();
  const taken = new Map<string, Entry>();
  for (const movement of movements) {
    const day = movement.recordedAt && dayOf(movement.recordedAt, time_zone);
    const key = `${day} ${movement.itemId}`;
    const line = movement.type === "consumption" ? taken.get(key) : undefined;
    if (line) {
      line.quantity += movement.quantity;
      line.deliveries += 1;
      continue;
    }
    const entry = { ...movement, deliveries: 1 };
    if (movement.type === "consumption") taken.set(key, entry);
    days.set(day, [...(days.get(day) ?? []), entry]);
  }
  return [...days];
}

function dayLabel(day: string, { locale, time_zone }: LedgerBusiness) {
  if (!day) return "Registrados por otras personas";
  const now = Date.now();
  if (day === dayOf(new Date(now), time_zone)) return "Hoy";
  if (day === dayOf(new Date(now - 86_400_000), time_zone)) return "Ayer";
  return new Intl.DateTimeFormat(locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(day));
}

function detail(entry: Entry, { currency, locale }: LedgerBusiness) {
  return [
    movementNames[entry.type],
    entry.type === "consumption" &&
      `${entry.deliveries} ${entry.deliveries === 1 ? "entrega" : "entregas"}`,
    entry.cost !== null && formatMinorUnits(BigInt(entry.cost), currency, locale),
    entry.reason !== movementNames[entry.type] && entry.reason,
  ]
    .filter(Boolean)
    .join(" · ");
}

export function ItemFicha({
  item,
  locale,
  canAdjust,
  onOpenEntry,
  onOpenAdjust,
  onClear,
}: {
  item: InventoryItem;
  locale: string;
  canAdjust: boolean;
  onOpenEntry: (itemId: string) => void;
  onOpenAdjust: (itemId: string) => void;
  onClear: () => void;
}) {
  const card = useRef<HTMLElement>(null);
  // It opens above the list, which may be scrolled past it.
  useEffect(() => {
    card.current?.scrollIntoView?.({ block: "nearest" });
  }, []);
  return (
    <section
      ref={card}
      className="mb-6 scroll-mt-24 flex flex-wrap items-end justify-between gap-x-6 gap-y-4 rounded-lg border border-border bg-card p-5"
      aria-label={`Ficha de ${item.name}`}
    >
      <div>
        <p className="text-[0.8125rem] text-muted-foreground">
          {item.kind === "product" ? "Producto terminado" : "Ingrediente"}
        </p>
        <h2 className="mt-0.5 font-serif text-[1.75rem] leading-tight font-normal tracking-[-0.02em]">
          {item.name}
        </h2>
        <p
          className={`mt-1 text-[1.375rem] font-semibold tracking-[-0.02em] tabular-nums ${
            item.quantity <= 0 ? "text-warn" : "text-foreground"
          }`}
        >
          {item.quantity === 0 ? "Agotado" : formatQuantity(item.quantity, item.unit, locale)}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" onClick={() => onOpenEntry(item.id)}>
          Registrar entrada
        </Button>
        {canAdjust && (
          <Button type="button" variant="outline" onClick={() => onOpenAdjust(item.id)}>
            Ajustar
          </Button>
        )}
        <Button type="button" variant="ghost" onClick={onClear}>
          Ver todo
        </Button>
      </div>
      {item.quantity < 0 && (
        <p className="basis-full text-[0.8125rem] text-muted-foreground">
          Se vendió más de lo registrado. Falta anotar una entrada o hacer un conteo físico.
        </p>
      )}
      {!canAdjust && (
        <p className="basis-full text-[0.8125rem] text-muted-foreground">
          Para ajustar existencias necesitas el permiso «Registrar mermas y devoluciones físicas».
        </p>
      )}
    </section>
  );
}

export function InventoryLedger({
  business,
  items,
  movements,
  selectedItem,
}: {
  business: LedgerBusiness;
  items: InventoryItem[];
  movements: InventoryMovement[];
  selectedItem?: InventoryItem;
}) {
  const { locale, time_zone: timeZone } = business;
  const time = new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", timeZone });
  const days = byDay(
    selectedItem ? movements.filter(({ itemId }) => itemId === selectedItem.id) : movements,
    business,
  );

  if (!days.length)
    return (
      <Section id="inventory-ledger" title="Movimientos">
        <p className="border-t border-border py-4 text-[0.8125rem] text-muted-foreground">
          {selectedItem
            ? "Este artículo no tiene movimientos todavía."
            : "Aún no hay movimientos. Registra una entrada para empezar."}
        </p>
      </Section>
    );

  return (
    <div className="grid gap-7">
      {days.map(([day, entries]) => (
        <Section
          key={day}
          id={`inventory-day-${day || "unknown"}`}
          title={dayLabel(day, business)}
          count={entries.length}
        >
          <ul>
            {entries.map((entry) => {
              const item = items.find(({ id }) => id === entry.itemId);
              return (
                <li
                  key={entry.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 border-t border-border py-3"
                >
                  <span className="min-w-0 wrap-anywhere">
                    <b className="block font-medium text-foreground">{item?.name ?? "Artículo"}</b>
                    <small className="block text-[0.8125rem] text-muted-foreground">
                      {detail(entry, business)}
                    </small>
                    {entry.pending && <State tone="warn">Por sincronizar</State>}
                  </span>
                  <span className="text-right font-medium whitespace-nowrap tabular-nums">
                    {entry.quantity > 0 && "+"}
                    {formatQuantity(entry.quantity, item?.unit ?? "unit", locale)}
                    {entry.recordedAt && (
                      <time
                        dateTime={entry.recordedAt}
                        className="block text-[0.75rem] font-normal text-muted-foreground"
                      >
                        {time.format(new Date(entry.recordedAt))}
                      </time>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        </Section>
      ))}
    </div>
  );
}
