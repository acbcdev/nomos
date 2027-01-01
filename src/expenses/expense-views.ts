import {
  currencyScale,
  decimalSeparator,
  formatMinorUnits,
  parseMinorUnits,
} from "@/business/money";
import { unitLabel } from "@/notes/notes-model";
import type { Operations, PendingOperation } from "@/sync/outbox";
import type { BusinessCopy } from "@/sync/read-business";

const ZERO = 0n;

export type ExpenseBusiness = {
  id: string;
  name: string;
  currency: string;
  locale: string;
  time_zone?: string;
  accent?: string;
  enabled_modules: string[];
};

/** An Inventario entry with no expense yet. */
export type InventoryEntryOption = {
  id: string;
  item: string;
  cost: string | null;
  day: string;
};

export type ExpenseEntry = {
  id: string;
  amountMinor: string;
  concept: string;
  recordedAt: string;
  operationalDay: string;
  /** Only on this device. */
  pending: boolean;
  hasReceipt: boolean;
  /** Name of the file while it is still on this device. */
  waitingReceipt: string | null;
  cash: boolean;
  /** What was bought with it, as Inventario has it. */
  linkedPurchase: string | null;
};

/** What the server did not accept, and why. */
export type RejectedExpense = { id: string; concept: string; reason: string };

export const EXPENSE_FILTERS = [
  ["all", "Todos"],
  ["pending", "Por sincronizar"],
  ["noreceipt", "Sin comprobante"],
] as const;

export type ExpenseFilter = (typeof EXPENSE_FILTERS)[number][0];

export const PAGE_SIZES = [10, 20, 50] as const;

export const RECEIPT_ERROR =
  "El comprobante debe ser una imagen JPG, PNG o WebP, o un PDF de hasta 5 MB.";

export function isValidReceiptFile(file: File) {
  return (
    file.size <= 5 * 1024 * 1024 &&
    ["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(file.type)
  );
}

export function parseExpenseAmount(
  raw: string,
  business: Pick<ExpenseBusiness, "currency" | "locale">,
) {
  const minor = parseMinorUnits(
    raw,
    currencyScale(business.currency, business.locale),
    decimalSeparator(business.locale),
  );
  return minor !== null && minor > ZERO ? minor : null;
}

export function formatExpenseMoney(
  minor: string | bigint,
  business: Pick<ExpenseBusiness, "currency" | "locale">,
) {
  return formatMinorUnits(
    typeof minor === "bigint" ? minor : BigInt(minor),
    business.currency,
    business.locale,
  );
}

function dayKeyFor(date: Date, timeZone?: string) {
  return new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone,
  }).format(date);
}

export function dayLabelFor(
  dayIsoOrTimestamp: string,
  locale: string,
  timeZone?: string,
  dateOnly = false,
) {
  const date = new Date(dateOnly ? `${dayIsoOrTimestamp}T12:00:00Z` : dayIsoOrTimestamp);
  if (Number.isNaN(date.getTime())) return dayIsoOrTimestamp;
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

export function timeLabelFor(iso: string, locale: string, timeZone?: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  }).format(date);
}

/** Everything Gastos shows, from the copy on this device plus what this member has not synced. */
export function expensesView(
  copy: BusinessCopy,
  pending: PendingOperation[],
  waiting: ReadonlyMap<string, string> = new Map(),
) {
  const { locale, time_zone: timeZone } = copy.business;
  const operations = new Map(copy.operations.map((entry) => [entry.id, entry]));
  const items = new Map(copy.inventory_items.map((item) => [item.id, item]));
  const accepted = pending.filter((operation) => !operation.error);
  const recorded = <Type extends keyof Operations>(type: Type) =>
    accepted.flatMap((operation) =>
      operation.type === type
        ? [{ ...operation, data: operation.data as unknown as Operations[Type] }]
        : [],
    );

  const links = new Map(
    recorded("expense.link").map(({ data }) => [data.inventory_movement_id, data.expense_id]),
  );
  const entries = copy.inventory_movements
    .filter(({ type }) => type === "purchase" || type === "entry")
    .map((movement) => {
      const item = items.get(movement.inventory_item_id);
      const quantity = Number(movement.quantity).toLocaleString(locale);
      const operation = operations.get(movement.operation_id);
      return {
        id: movement.id,
        item: `${item?.name ?? "Artículo"} · ${quantity} ${item ? unitLabel(item.unit) : ""}`.trim(),
        cost: movement.cost === null ? null : String(movement.cost),
        day: operation ? dayLabelFor(operation.operational_day, locale, timeZone, true) : "",
        recordedAt: operation?.recorded_at ?? "",
        expense: movement.expense_id ?? links.get(movement.id) ?? null,
      };
    });
  const purchaseOf = (id: string) => entries.find(({ expense }) => expense === id)?.item ?? null;

  const known = new Set(copy.expenses.map(({ id }) => id));
  const expenses: ExpenseEntry[] = [
    ...copy.expenses.map((row) => {
      const operation = operations.get(row.operation_id);
      return {
        id: row.id,
        amountMinor: String(row.amount),
        concept: row.description,
        recordedAt: operation?.recorded_at ?? "",
        operationalDay: operation
          ? dayLabelFor(operation.operational_day, locale, timeZone, true)
          : "Sin fecha",
        pending: false,
        hasReceipt: Boolean(row.receipt_path),
        waitingReceipt: waiting.get(row.id) ?? null,
        cash: Boolean(row.cash_register_id),
        linkedPurchase: purchaseOf(row.id),
      };
    }),
    ...recorded("expense.create")
      .filter(({ id }) => !known.has(id))
      .map(({ id, data, recordedAt }) => ({
        id,
        amountMinor: String(data.amount),
        concept: data.description,
        recordedAt,
        operationalDay: dayLabelFor(recordedAt, locale, timeZone),
        pending: true,
        hasReceipt: Boolean(data.receipt_path),
        waitingReceipt: waiting.get(id) ?? null,
        cash: Boolean(data.cash_register_id),
        linkedPurchase: purchaseOf(id),
      })),
  ].sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));

  const rejected: RejectedExpense[] = pending.flatMap(({ id, type, data, error }) => {
    if (!error) return [];
    if (type === "expense.create")
      return [{ id, concept: (data as Operations["expense.create"]).description, reason: error }];
    if (type !== "expense.link") return [];
    const { expense_id: expenseId } = data as Operations["expense.link"];
    const concept = expenses.find((entry) => entry.id === expenseId)?.concept ?? "Gasto";
    return [{ id, concept: `Vínculo de ${concept}`, reason: error }];
  });

  const options: InventoryEntryOption[] = entries
    .filter(({ expense }) => !expense)
    .toSorted((a, b) => b.recordedAt.localeCompare(a.recordedAt))
    .map(({ id, item, cost, day }) => ({ id, item, cost, day }));

  return {
    expenses,
    rejected,
    unlinkedEntries: options,
    /** What was written before, latest first: most expenses repeat. */
    concepts: [...new Set(expenses.map(({ concept }) => concept))].slice(0, 30),
  };
}

function normalizeSearch(text: string) {
  return text
    .toLocaleLowerCase("es")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "");
}

export function narrowExpenses(entries: ExpenseEntry[], query: string, filter: ExpenseFilter) {
  const term = normalizeSearch(query.trim());
  return entries.filter((entry) => {
    if (filter === "pending" && !entry.pending) return false;
    if (filter === "noreceipt" && entry.hasReceipt) return false;
    if (term && !normalizeSearch(entry.concept).includes(term)) return false;
    return true;
  });
}

export function groupExpensesByDay(entries: ExpenseEntry[]) {
  const groups: Array<{ day: string; items: ExpenseEntry[] }> = [];
  for (const entry of entries) {
    const last = groups.at(-1);
    if (last?.day === entry.operationalDay) last.items.push(entry);
    else groups.push({ day: entry.operationalDay, items: [entry] });
  }
  return groups;
}

/** How many expenses each day has and what they add up to. */
export function dayTotalsFor(entries: ExpenseEntry[]) {
  const totals: Record<string, { count: number; amount: bigint }> = {};
  for (const { operationalDay, amountMinor } of entries) {
    const { count, amount } = totals[operationalDay] ?? { count: 0, amount: ZERO };
    totals[operationalDay] = { count: count + 1, amount: amount + BigInt(amountMinor) };
  }
  return totals;
}

export const pageCount = (total: number, pageSize: number) =>
  Math.max(1, Math.ceil(total / pageSize));

export function pageNumbersFor(current: number, pages: number): Array<number | "…"> {
  const keep = [...new Set([0, pages - 1, current - 1, current, current + 1])]
    .filter((n) => n >= 0 && n < pages)
    .sort((a, b) => a - b);
  return keep.flatMap((n, index) => (index > 0 && n - keep[index - 1]! > 1 ? ["…", n] : [n]));
}
