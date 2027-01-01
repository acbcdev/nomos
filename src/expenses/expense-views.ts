import {
  currencyScale,
  decimalSeparator,
  formatMinorUnits,
  parseMinorUnits,
} from "@/business/money";
import { attempt } from "@/lib/utils";
import type { ExpenseDraft } from "./storage";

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

export type SyncedExpense = {
  operation_id: string;
  amount_minor_units: string;
  description: string;
  receipt_path: string | null;
  cash_register_id?: string | null;
  recorded_at: string;
  operational_day: string;
  created_by: string;
};

export type InventoryMovementOption = {
  operation_id: string;
  item_name: string;
  quantity_base: number | null;
  purchase_amount_minor_units?: string | null;
  operational_day: string;
};

export type ExpenseInventoryLink = {
  expense_operation_id: string;
  expense_description: string;
  amount_minor_units: string;
  inventory_operation_id: string;
  item_name: string;
  quantity_base: number | null;
  linked_at: string;
};

export type ExpenseEntry = {
  id: string;
  amountMinor: string;
  concept: string;
  recordedAt: string;
  operationalDay: string;
  pending: boolean;
  hasReceipt: boolean;
  receiptLabel: string | null;
  receiptPath: string | null;
  cash: boolean;
  linkedPurchase: ExpenseInventoryLink | null;
  draft?: ExpenseDraft;
};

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

export function buildExpenseEntries({
  rows,
  drafts,
  links,
  business,
}: {
  rows: SyncedExpense[];
  drafts: ExpenseDraft[];
  links: ExpenseInventoryLink[];
  business: Pick<ExpenseBusiness, "locale" | "time_zone">;
}): ExpenseEntry[] {
  const pendingDrafts = drafts.filter((draft) => draft.status === "pending");
  const syncedIds = new Set(rows.map((row) => row.operation_id));
  const pendingEntries: ExpenseEntry[] = pendingDrafts
    .filter((draft) => !syncedIds.has(draft.operationId))
    .map((draft) => {
      const receiptName =
        draft.receipt && "name" in draft.receipt && typeof draft.receipt.name === "string"
          ? draft.receipt.name
          : draft.receipt
            ? "Comprobante"
            : null;
      return {
        id: draft.operationId,
        amountMinor: draft.amount,
        concept: draft.description,
        recordedAt: draft.recordedAt,
        operationalDay: dayLabelFor(draft.recordedAt, business.locale, business.time_zone),
        pending: true,
        hasReceipt: Boolean(draft.receipt),
        receiptLabel: receiptName,
        receiptPath: null,
        cash: Boolean(draft.cashRegisterId),
        linkedPurchase: null,
        draft,
      };
    });

  const syncedEntries: ExpenseEntry[] = rows.map((row) => ({
    id: row.operation_id,
    amountMinor: row.amount_minor_units,
    concept: row.description,
    recordedAt: row.recorded_at,
    operationalDay: dayLabelFor(row.operational_day, business.locale, business.time_zone, true),
    pending: false,
    hasReceipt: Boolean(row.receipt_path),
    receiptLabel: row.receipt_path ? "Comprobante adjunto" : null,
    receiptPath: row.receipt_path,
    cash: Boolean(row.cash_register_id),
    linkedPurchase: links.find((link) => link.expense_operation_id === row.operation_id) ?? null,
  }));

  return [...pendingEntries, ...syncedEntries].sort(
    (a, b) => new Date(b.recordedAt).getTime() - new Date(a.recordedAt).getTime(),
  );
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

export function dayTotalsFor(entries: ExpenseEntry[]) {
  const totals: Record<string, number> = {};
  for (const entry of entries)
    totals[entry.operationalDay] = (totals[entry.operationalDay] ?? 0) + 1;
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

export function errorText(error: unknown) {
  return error &&
    typeof error === "object" &&
    "message" in error &&
    typeof error.message === "string"
    ? error.message
    : "No se pudo completar la operación.";
}

/** Tries every draft, so one rejected expense does not block the ones recorded after it. */
export async function syncDrafts(
  drafts: ExpenseDraft[],
  sync: (draft: ExpenseDraft) => Promise<void>,
) {
  const failures: unknown[] = [];
  for (const draft of drafts) {
    const failure = await attempt(() => sync(draft));
    if (failure) failures.push(failure.cause);
  }
  if (failures.length)
    throw new Error(
      `Sin sincronizar: ${failures.length} de ${drafts.length}. ${errorText(failures[0])}`,
    );
}
