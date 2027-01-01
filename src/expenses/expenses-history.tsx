import { useState } from "react";
import { State } from "@/business/page";
import { Input } from "@/components/ui/input";
import {
  EXPENSE_FILTERS,
  PAGE_SIZES,
  dayTotalsFor,
  formatExpenseMoney,
  groupExpensesByDay,
  narrowExpenses,
  pageCount,
  timeLabelFor,
  type ExpenseBusiness,
  type ExpenseEntry,
  type ExpenseFilter,
} from "./expense-views";
import { HistoryPages } from "./history-pages";

export function ExpensesHistory({
  entries,
  business,
  selectedId,
  onSelect,
}: {
  entries: ExpenseEntry[];
  business: ExpenseBusiness;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ExpenseFilter>("all");
  const [pageSize, setPageSize] = useState<number>(20);
  const [page, setPage] = useState(0);

  const counts = {
    all: entries.length,
    pending: entries.filter((entry) => entry.pending).length,
    noreceipt: entries.filter((entry) => !entry.hasReceipt).length,
  };
  const filtered = narrowExpenses(entries, query, filter);

  const current = Math.min(page, pageCount(filtered.length, pageSize) - 1);
  const from = current * pageSize;
  const visible = filtered.slice(from, from + pageSize);
  const totals = dayTotalsFor(filtered);
  const groups = groupExpensesByDay(visible);

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Input
          type="search"
          aria-label="Buscar gasto"
          placeholder="Buscar por concepto…"
          className="h-10 min-h-10! max-w-[18rem] flex-1 basis-48"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setPage(0);
          }}
        />
        <div
          className="ml-auto inline-flex flex-wrap rounded-lg border border-border p-0.5"
          role="group"
          aria-label="Filtrar gastos"
        >
          {EXPENSE_FILTERS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={filter === id}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-md px-2.5 text-[0.75rem] font-medium text-muted-foreground transition-colors hover:text-foreground aria-pressed:bg-muted aria-pressed:text-foreground"
              onClick={() => {
                setFilter(id);
                setPage(0);
              }}
            >
              {label}
              {id !== "all" && <span className="text-faint tabular-nums">{counts[id]}</span>}
            </button>
          ))}
        </div>
      </div>

      <h2 className="mb-4 font-serif text-[1.375rem] leading-tight font-normal tracking-[-0.01em]">
        Historial
      </h2>

      {visible.length === 0 ? (
        <p className="border-t border-border py-4 text-[0.8125rem] text-muted-foreground">
          {entries.length === 0 ? "Aún no hay gastos registrados." : "Ningún gasto coincide."}
        </p>
      ) : (
        <div className="grid gap-6">
          {groups.map(({ day, items }) => (
            <section key={day} aria-label={day}>
              <h3 className="sticky top-14 z-1 mb-1.5 flex items-baseline gap-2.5 bg-background/95 py-1 font-serif text-[1.125rem] font-normal backdrop-blur-xs">
                {day}
                <span className="font-sans text-[0.8125rem] text-faint tabular-nums">
                  {items.length}
                  {(totals[day]?.count ?? 0) > items.length ? ` de ${totals[day]!.count}` : ""}
                </span>
                <span className="ml-auto font-sans text-[0.8125rem] text-muted-foreground tabular-nums">
                  {formatExpenseMoney(totals[day]?.amount ?? BigInt(0), business)}
                </span>
              </h3>
              <ul>
                {items.map((entry) => (
                  <HistoryRow
                    key={entry.id}
                    entry={entry}
                    business={business}
                    active={selectedId === entry.id}
                    onSelect={onSelect}
                  />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      {filtered.length > PAGE_SIZES[0] && (
        <HistoryPages
          total={filtered.length}
          page={current}
          pageSize={pageSize}
          onPage={setPage}
          onPageSize={(size) => {
            setPageSize(size);
            setPage(0);
          }}
        />
      )}
    </div>
  );
}

function HistoryRow({
  entry,
  business,
  active,
  onSelect,
}: {
  entry: ExpenseEntry;
  business: ExpenseBusiness;
  active: boolean;
  onSelect: (id: string) => void;
}) {
  const detailParts = [
    entry.cash && "Caja",
    !entry.hasReceipt
      ? "Sin comprobante"
      : entry.waitingReceipt
        ? "Comprobante por subir"
        : "Con comprobante",
    entry.linkedPurchase && "Vinculado",
  ].filter(Boolean);
  return (
    <li className="mb-0.5">
      <button
        type="button"
        aria-pressed={active}
        className={`-mx-3 grid min-h-14 w-[calc(100%+1.5rem)] grid-cols-[4.5rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-muted/55 min-[600px]:grid-cols-[4.5rem_minmax(0,1fr)_auto_6.5rem] ${
          active ? "bg-muted shadow-[inset_3px_0_0_var(--accent-ink)]" : ""
        }`}
        onClick={() => onSelect(entry.id)}
      >
        <time className="text-[0.8125rem] whitespace-nowrap text-faint tabular-nums">
          {timeLabelFor(entry.recordedAt, business.locale, business.time_zone) || "—"}
        </time>
        <span className="min-w-0 wrap-anywhere">
          <b className="block font-medium text-foreground">{entry.concept}</b>
          <small className="block text-[0.8125rem] text-muted-foreground">
            {detailParts.join(" · ")}
          </small>
        </span>
        <span className="col-start-2 min-[600px]:col-start-auto">
          {entry.pending && <State tone="warn">Por sincronizar</State>}
        </span>
        <span className="col-start-3 row-start-1 text-right font-semibold whitespace-nowrap tabular-nums min-[600px]:col-start-auto min-[600px]:row-auto">
          {formatExpenseMoney(entry.amountMinor, business)}
        </span>
      </button>
    </li>
  );
}
