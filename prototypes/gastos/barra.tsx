import { useState } from "react";
import { Days, narrow, Tools, type Filter, type VariantProps } from "./parts";
import { PageNumbers, SizeSelect, Step, dayTotals } from "./paging";
import { PanelLayout } from "./panel-layout";

// Barra: everything about paging in one bar under the list — range on the left, numbered pages in the middle,
// «Mostrar» on the right. Nothing above the list but search and filters.
const sizes = [10, 20, 50] as const;

export function Barra(props: VariantProps) {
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
            <Days
              list={list.slice(from, to)}
              row={row}
              totals={dayTotals(list)}
              empty={list.length ? undefined : "Ningún gasto coincide."}
            />
            {list.length > sizes[0] && (
              <nav className="g-bar" aria-label="Páginas del historial">
                <span className="n-help" role="status">
                  {from + 1}–{to} de {list.length} gastos
                </span>
                <div className="g-bar-pages">
                  <Step dir="prev" disabled={current === 0} onClick={() => go(current - 1)} />
                  <PageNumbers current={current} pages={pages} go={go} />
                  <Step
                    dir="next"
                    disabled={current >= pages - 1}
                    onClick={() => go(current + 1)}
                  />
                </div>
                <SizeSelect
                  value={size}
                  options={sizes}
                  unit="gastos"
                  onChange={(n) => (setSize(n), setPage(0))}
                />
              </nav>
            )}
          </>
        );
      }}
    </PanelLayout>
  );
}
