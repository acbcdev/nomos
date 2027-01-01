import { useState } from "react";
import { when } from "../data";
import { Days, narrow, Tools, type Filter, type VariantProps } from "../parts";
import { PanelLayout } from "../panel-layout";

// Páginas, round 2. Same numbered pages, fixed for how they handle the items: the reader picks how many to see
// (10 / 20 / 50), a day that spans two pages says so («1 de 3»), the range and prev/next are at the top too, and
// the pager lists page numbers.
const sizes = [10, 20, 50] as const;

// 1 … 4 5 6 … 12: first, last and the neighbours of the current page.
function pageList(current: number, pages: number) {
  const keep = [...new Set([0, pages - 1, current - 1, current, current + 1])]
    .filter((n) => n >= 0 && n < pages)
    .sort((a, b) => a - b);
  return keep.flatMap((n, i) => (i && n - keep[i - 1] > 1 ? ["…", n] : [n]));
}

export function Paginas(props: VariantProps) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [size, setSize] = useState<number>(20);
  const [page, setPage] = useState(0);
  return (
    <PanelLayout {...props}>
      {(row) => {
        const list = narrow(props.g.expenses, q, filter);
        const pages = Math.max(1, Math.ceil(list.length / size));
        const current = Math.min(page, pages - 1);
        const from = current * size;
        const to = Math.min(list.length, from + size);
        const totals: Record<string, number> = {};
        for (const x of list) totals[when(x.at).day] = (totals[when(x.at).day] ?? 0) + 1;
        const go = (next: number) => {
          setPage(next);
          window.scrollTo({ top: 0 });
        };
        const prev = (
          <button
            type="button"
            className="n-button"
            disabled={current === 0}
            onClick={() => go(current - 1)}
          >
            ‹ Más recientes
          </button>
        );
        const next = (
          <button
            type="button"
            className="n-button"
            disabled={current >= pages - 1}
            onClick={() => go(current + 1)}
          >
            Más antiguos ›
          </button>
        );
        return (
          <>
            <Tools
              g={props.g}
              q={q}
              setQ={(v) => (setQ(v), setPage(0))}
              filter={filter}
              setFilter={(f) => (setFilter(f), setPage(0))}
            />
            <div className="g-range">
              <span className="n-help" role="status">
                {list.length ? `${from + 1}–${to} de ${list.length} gastos` : "0 gastos"}
              </span>
              <div className="n-filter" role="group" aria-label="Gastos por página">
                {sizes.map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={size === n}
                    onClick={() => (setSize(n), setPage(0))}
                  >
                    {n}
                  </button>
                ))}
                <span className="g-range-label">por página</span>
              </div>
            </div>
            <Days
              list={list.slice(from, to)}
              row={row}
              totals={totals}
              empty={list.length ? undefined : "Ningún gasto coincide."}
            />
            {pages > 1 && (
              <nav className="g-pager" aria-label="Páginas del historial">
                {prev}
                <ol className="g-pages">
                  {pageList(current, pages).map((n, i) => (
                    <li key={`${n}-${i}`}>
                      {n === "…" ? (
                        <span aria-hidden="true">…</span>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Página ${Number(n) + 1}`}
                          aria-current={n === current ? "page" : undefined}
                          onClick={() => go(Number(n))}
                        >
                          {Number(n) + 1}
                        </button>
                      )}
                    </li>
                  ))}
                </ol>
                {next}
              </nav>
            )}
          </>
        );
      }}
    </PanelLayout>
  );
}
