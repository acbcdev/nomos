import { ChevronLeft, ChevronRight } from "lucide-react";
import { PAGE_SIZES, pageCount, pageNumbersFor } from "./expense-views";

/** Pages of the expense history. `page` starts at zero. */
export function HistoryPages({
  total,
  page,
  pageSize,
  onPage,
  onPageSize,
}: {
  total: number;
  page: number;
  pageSize: number;
  onPage: (page: number) => void;
  onPageSize: (size: number) => void;
}) {
  const pages = pageCount(total, pageSize);
  const from = page * pageSize;
  const to = Math.min(total, from + pageSize);

  function goTo(next: number) {
    onPage(next);
    if (!navigator.userAgent.includes("jsdom")) window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <nav
      className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-4 sm:grid sm:grid-cols-[1fr_auto_1fr]"
      aria-label="Páginas del historial"
    >
      <span className="text-[0.8125rem] text-muted-foreground tabular-nums" role="status">
        {from + 1}–{to} de {total} gastos
      </span>
      <div className="flex items-center justify-center gap-1">
        <button
          type="button"
          aria-label="Más recientes"
          disabled={page === 0}
          className="grid size-9 place-items-center rounded-md text-muted-foreground hover:bg-muted disabled:cursor-not-allowed disabled:opacity-35"
          onClick={() => goTo(page - 1)}
        >
          <ChevronLeft size={18} aria-hidden="true" />
        </button>
        <ol className="flex items-center gap-1">
          {pageNumbersFor(page, pages).map((item, idx) => (
            <li key={`${item}-${idx}`}>
              {item === "…" ? (
                <span className="grid h-9 w-6 place-items-center text-faint" aria-hidden="true">
                  …
                </span>
              ) : (
                <button
                  type="button"
                  aria-label={`Página ${item + 1}`}
                  aria-current={item === page ? "page" : undefined}
                  className="grid h-9 min-w-9 place-items-center rounded-md px-1.5 text-[0.8125rem] font-medium tabular-nums text-muted-foreground hover:bg-muted/60 aria-[current=page]:bg-muted aria-[current=page]:font-semibold aria-[current=page]:text-foreground aria-[current=page]:shadow-[inset_0_0_0_1px_var(--border)]"
                  onClick={() => goTo(item)}
                >
                  {item + 1}
                </button>
              )}
            </li>
          ))}
        </ol>
        <button
          type="button"
          aria-label="Más antiguos"
          disabled={page >= pages - 1}
          className="grid size-9 place-items-center rounded-md text-muted-foreground hover:bg-muted disabled:cursor-not-allowed disabled:opacity-35"
          onClick={() => onPage(page + 1)}
        >
          <ChevronRight size={18} aria-hidden="true" />
        </button>
      </div>
      <label className="inline-flex items-center gap-2 text-[0.8125rem] text-muted-foreground">
        <span>Mostrar</span>
        <select
          className="h-9 rounded-md border border-border bg-card px-2 text-[0.8125rem] text-foreground"
          value={pageSize}
          onChange={(event) => onPageSize(Number(event.target.value))}
        >
          {PAGE_SIZES.map((n) => (
            <option key={n} value={n}>
              {n} gastos
            </option>
          ))}
        </select>
      </label>
    </nav>
  );
}
