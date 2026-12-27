import { formatMinorUnits } from "@/business/money";
import { Section, State } from "@/business/Page";
import { Button } from "@/components/ui/button";
import type {
  Business,
  InventoryAdjustment,
  InventoryItem,
  InventoryMovement,
} from "./inventory-types";
import type { InventoryDraft } from "./storage";

type LedgerEntry = {
  key: string;
  itemId: string;
  itemName: string;
  unit: string;
  kindLabel: string;
  detail: string;
  signedQtyText: string;
  timestampMs: number;
  dayKey: string;
  dayLabel: string;
  timeLabel: string;
  draft?: InventoryDraft;
};

const displayUnit = (unit: string) => (unit === "unit" ? "u" : unit);

const entryNames: Record<string, string> = {
  purchase: "Compra",
  manual_entry: "Entrada manual",
};

const adjustmentNames: Record<string, string> = {
  loss: "Merma",
  surplus: "Sobrante",
  return: "Devolución física",
};

function dayKeyFor(date: Date, timeZone?: string) {
  return new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone,
  }).format(date);
}

function dayLabelFor(date: Date, locale: string, timeZone?: string, dateOnly = false) {
  const tz = dateOnly ? "UTC" : timeZone;
  const now = new Date();
  const key = dayKeyFor(date, tz);
  if (key === dayKeyFor(now, timeZone)) return "Hoy";
  const yesterday = new Date(now.getTime() - 86_400_000);
  if (key === dayKeyFor(yesterday, timeZone)) return "Ayer";
  return new Intl.DateTimeFormat(locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: tz,
  }).format(date);
}

function buildLedgerEntries({
  items,
  movements,
  adjustments,
  drafts,
  business,
}: {
  items: InventoryItem[];
  movements: InventoryMovement[];
  adjustments: InventoryAdjustment[];
  drafts: InventoryDraft[];
  business: Business;
}) {
  const locale = business.locale ?? "es-CO";
  const timeZone = business.time_zone;
  const qtyFormat = new Intl.NumberFormat(locale, { maximumFractionDigits: 6 });
  const timeFormat = new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  });
  const unitOf = (id: string) => items.find((item) => item.id === id)?.base_unit ?? "";

  const rows: LedgerEntry[] = [];

  for (const draft of drafts) {
    if (draft.status !== "pending") continue;
    const item = items.find((candidate) => candidate.id === draft.itemId);
    const date = new Date(draft.recordedAt);
    const kindLabel = entryNames[draft.movementKind] ?? "Entrada";
    const amountText =
      draft.amount && business.currency
        ? formatMinorUnits(BigInt(draft.amount), business.currency, locale)
        : "";
    const qtyText =
      draft.movementKind === "purchase"
        ? `${draft.packageCount ?? 0} paq.${draft.packageContent ? ` · ${draft.packageContent} ${displayUnit(draft.packageUnit ?? "")}` : ""}`
        : `+ ${qtyFormat.format(draft.quantity ?? 0)} ${displayUnit(draft.unit ?? "")}`;
    rows.push({
      key: `draft-${draft.operationId}`,
      itemId: draft.itemId,
      itemName: item?.name ?? "Artículo guardado",
      unit: item?.base_unit ?? "",
      kindLabel,
      detail: [kindLabel, amountText].filter(Boolean).join(" · "),
      signedQtyText: qtyText,
      timestampMs: date.getTime(),
      dayKey: dayKeyFor(date, timeZone),
      dayLabel: dayLabelFor(date, locale, timeZone),
      timeLabel: timeFormat.format(date),
      draft,
    });
  }

  for (const movement of movements) {
    const unit = unitOf(movement.item_id);
    const rawDate = movement.created_at || movement.operational_day;
    const dateOnly = !movement.created_at;
    const date = new Date(rawDate);
    const kindLabel = entryNames[movement.movement_kind] ?? "Entrada";
    const amountText =
      movement.purchase_amount_minor_units && business.currency
        ? formatMinorUnits(BigInt(movement.purchase_amount_minor_units), business.currency, locale)
        : "";
    rows.push({
      key: `mov-${movement.operation_id}`,
      itemId: movement.item_id,
      itemName: movement.item_name,
      unit,
      kindLabel,
      detail: [kindLabel, amountText].filter(Boolean).join(" · "),
      signedQtyText:
        movement.quantity_base === null
          ? "Sin contenido"
          : `+ ${qtyFormat.format(movement.quantity_base)} ${displayUnit(unit)}`,
      timestampMs: date.getTime(),
      dayKey: dayKeyFor(date, dateOnly ? "UTC" : timeZone),
      dayLabel: dayLabelFor(date, locale, timeZone, dateOnly),
      timeLabel: dateOnly ? "" : timeFormat.format(date),
    });
  }

  for (const adjustment of adjustments) {
    const unit = unitOf(adjustment.item_id);
    const date = new Date(adjustment.created_at);
    const kindLabel = adjustmentNames[adjustment.kind] ?? "Ajuste";
    const sign = adjustment.kind === "loss" ? "−" : "+";
    rows.push({
      key: `adj-${adjustment.operation_id}`,
      itemId: adjustment.item_id,
      itemName: adjustment.item_name,
      unit,
      kindLabel,
      detail: [kindLabel, adjustment.reason].filter(Boolean).join(" · "),
      signedQtyText: `${sign} ${qtyFormat.format(adjustment.quantity)} ${displayUnit(unit)}`,
      timestampMs: date.getTime(),
      dayKey: dayKeyFor(date, timeZone),
      dayLabel: dayLabelFor(date, locale, timeZone),
      timeLabel: timeFormat.format(date),
    });
  }

  return rows.sort((a, b) => b.timestampMs - a.timestampMs);
}

function groupByDay(entries: LedgerEntry[]) {
  const days = new Map<string, { label: string; entries: LedgerEntry[] }>();
  for (const entry of entries) {
    const bucket = days.get(entry.dayKey);
    if (bucket) bucket.entries.push(entry);
    else days.set(entry.dayKey, { label: entry.dayLabel, entries: [entry] });
  }
  return [...days.entries()];
}

export function ItemFicha({
  item,
  locale = "es-CO",
  canRecord,
  canAdjust,
  onOpenEntry,
  onOpenAdjust,
  onClear,
}: {
  item: InventoryItem;
  locale?: string;
  canRecord: boolean;
  canAdjust: boolean;
  onOpenEntry: (itemId: string) => void;
  onOpenAdjust: (itemId: string) => void;
  onClear: () => void;
}) {
  const qtyFormat = new Intl.NumberFormat(locale, { maximumFractionDigits: 6 });
  const out = item.quantity_on_hand === 0;
  return (
    <section
      className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4 rounded-lg border border-border bg-card p-5"
      aria-label={`Ficha de ${item.name}`}
    >
      <div>
        <p className="text-[0.8125rem] text-muted-foreground">
          {item.item_kind === "product" ? "Producto terminado" : "Ingrediente"}
        </p>
        <h2 className="mt-0.5 font-serif text-[1.75rem] leading-tight font-normal tracking-[-0.02em]">
          {item.name}
        </h2>
        <p
          className={`mt-1 text-[1.375rem] font-semibold tracking-[-0.02em] tabular-nums ${
            out ? "text-warn" : "text-foreground"
          }`}
        >
          {out
            ? "Agotado"
            : `${qtyFormat.format(item.quantity_on_hand)} ${displayUnit(item.base_unit)}`}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {canRecord && (
          <Button type="button" onClick={() => onOpenEntry(item.id)}>
            Registrar entrada
          </Button>
        )}
        {canAdjust && (
          <Button type="button" variant="outline" onClick={() => onOpenAdjust(item.id)}>
            Ajustar
          </Button>
        )}
        <button
          type="button"
          className="px-2 py-1 text-[0.8125rem] font-medium text-muted-foreground underline decoration-border underline-offset-[3px] hover:text-foreground"
          onClick={onClear}
        >
          Ver todo
        </button>
      </div>
      {canRecord && !canAdjust && (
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
  adjustments,
  drafts,
  selectedItem,
  online,
  working,
  onSyncDraft,
}: {
  business: Business;
  items: InventoryItem[];
  movements: InventoryMovement[];
  adjustments: InventoryAdjustment[];
  drafts: InventoryDraft[];
  selectedItem?: InventoryItem;
  online: boolean;
  working: boolean;
  onSyncDraft: (draft: InventoryDraft) => void;
}) {
  const allEntries = buildLedgerEntries({ items, movements, adjustments, drafts, business });
  const visible = selectedItem
    ? allEntries.filter((entry) => entry.itemId === selectedItem.id)
    : allEntries;
  const days = groupByDay(visible);

  if (!days.length) {
    return (
      <Section id="inventory-ledger-title" title="Libro de movimientos">
        <p className="border-t border-border py-4 text-[0.8125rem] text-muted-foreground">
          {selectedItem
            ? "Este artículo no tiene movimientos todavía."
            : "Aún no hay movimientos confirmados ni pendientes."}
        </p>
      </Section>
    );
  }

  return (
    <div className="grid gap-7">
      {days.map(([dayKey, group]) => (
        <Section
          key={dayKey}
          id={`inventory-day-${dayKey}`}
          title={group.label}
          count={`${group.entries.length}`}
        >
          <ul>
            {group.entries.map((entry) => (
              <li
                key={entry.key}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 border-t border-border py-3 min-[640px]:grid-cols-[3.5rem_minmax(0,1fr)_auto]"
              >
                <time className="text-[0.8125rem] text-faint tabular-nums">
                  {entry.timeLabel || "—"}
                </time>
                <span className="col-start-1 min-w-0 wrap-anywhere min-[640px]:col-start-auto">
                  <b className="block font-medium text-foreground">{entry.itemName}</b>
                  <small className="block text-[0.8125rem] text-muted-foreground">
                    {entry.detail}
                  </small>
                </span>
                <span className="col-start-2 row-start-1 row-end-3 text-right font-medium whitespace-nowrap tabular-nums min-[640px]:row-auto">
                  {entry.signedQtyText}
                </span>
                {entry.draft && (
                  <div className="col-span-full flex flex-wrap items-center gap-3 pt-1 min-[640px]:col-start-2">
                    <State tone="warn">Por sincronizar</State>
                    <button
                      type="button"
                      disabled={!online || working}
                      className="text-[0.8125rem] font-semibold underline decoration-border underline-offset-[3px] hover:decoration-foreground disabled:cursor-not-allowed disabled:opacity-45"
                      onClick={() => onSyncDraft(entry.draft!)}
                    >
                      {online ? "Sincronizar" : "Sin conexión"}
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Section>
      ))}
    </div>
  );
}
