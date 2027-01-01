import { useState } from "react";
import { when, type Expense } from "../data";
import { Days, narrow, Tools, type Filter, type VariantProps } from "../parts";
import { SizeSelect, Step } from "../paging";
import { PanelLayout } from "../panel-layout";

// Días: the page is a number of whole days, not of gastos, so a day never splits across two pages. The header says
// which days you're on («Vie 4 – Jue 26 nov · 7 días · 21 gastos»); a busy day makes a longer page.
const sizes = [7, 14, 30] as const;

const byDay = (list: Expense[]) => {
  const days: Expense[][] = [];
  for (const x of list) {
    const last = days.at(-1);
    if (last && when(last[0].at).day === when(x.at).day) last.push(x);
    else days.push([x]);
  }
  return days;
};

export function Dias(props: VariantProps) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [size, setSize] = useState<number>(7);
  const [page, setPage] = useState(0);
  return (
    <PanelLayout {...props}>
      {(row) => {
        const list = narrow(props.g.expenses, q, filter);
        const days = byDay(list);
        const pages = Math.max(1, Math.ceil(days.length / size));
        const current = Math.min(page, pages - 1);
        const shown = days.slice(current * size, (current + 1) * size);
        const gastos = shown.flat();
        const first = shown[0] && when(shown[0][0].at).day;
        const last = shown.at(-1) && when(shown.at(-1)![0].at).day;
        const go = (next: number) => (setPage(next), window.scrollTo({ top: 0 }));
        return (
          <>
            <Tools
              g={props.g}
              q={q}
              setQ={(v) => (setQ(v), setPage(0))}
              filter={filter}
              setFilter={(f) => (setFilter(f), setPage(0))}
            />
            <div className="g-range g-steps">
              <p className="g-days" role="status">
                <b>{first === last ? first : `${first} – ${last}`}</b>
                {shown.length > 0 && (
                  <small>
                    {shown.length} {shown.length === 1 ? "día" : "días"} · {gastos.length} gastos
                  </small>
                )}
              </p>
              <div className="g-steps-ctl">
                <SizeSelect
                  value={size}
                  options={sizes}
                  unit="días"
                  onChange={(n) => (setSize(n), setPage(0))}
                />
                <Step dir="prev" disabled={current === 0} onClick={() => go(current - 1)} />
                <Step dir="next" disabled={current >= pages - 1} onClick={() => go(current + 1)} />
              </div>
            </div>
            <Days
              list={gastos}
              row={row}
              empty={list.length ? undefined : "Ningún gasto coincide."}
            />
            {pages > 1 && (
              <nav className="g-pager" aria-label="Páginas del historial">
                <button
                  type="button"
                  className="n-button"
                  disabled={current === 0}
                  onClick={() => go(current - 1)}
                >
                  ‹ Más recientes
                </button>
                <span className="n-help">
                  Página {current + 1} de {pages}
                </span>
                <button
                  type="button"
                  className="n-button"
                  disabled={current >= pages - 1}
                  onClick={() => go(current + 1)}
                >
                  Más antiguos ›
                </button>
              </nav>
            )}
          </>
        );
      }}
    </PanelLayout>
  );
}
