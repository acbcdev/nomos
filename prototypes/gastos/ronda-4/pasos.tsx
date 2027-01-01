import { useState } from "react";
import { Days, narrow, Tools, type Filter, type VariantProps } from "../parts";
import { SizeSelect, Step, dayTotals } from "../paging";
import { PanelLayout } from "../panel-layout";

// Pasos: the controls are one compact line above the list («11–20 de 74 · Mostrar · ‹ ›»), no page numbers.
// Under the list, one wide «Más antiguos» button with what it will show, so you never scroll back up to turn the page.
const sizes = [10, 20, 50] as const;

export function Pasos(props: VariantProps) {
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
        const last = current >= pages - 1;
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
              <span className="n-help" role="status">
                {list.length ? `${from + 1}–${to} de ${list.length}` : "0 gastos"}
              </span>
              <div className="g-steps-ctl">
                <SizeSelect
                  value={size}
                  options={sizes}
                  unit="gastos"
                  onChange={(n) => (setSize(n), setPage(0))}
                />
                <Step dir="prev" disabled={current === 0} onClick={() => go(current - 1)} />
                <Step dir="next" disabled={last} onClick={() => go(current + 1)} />
              </div>
            </div>
            <Days
              list={list.slice(from, to)}
              row={row}
              totals={dayTotals(list)}
              empty={list.length ? undefined : "Ningún gasto coincide."}
            />
            {list.length > size &&
              (last ? (
                <p className="n-help g-end">Es todo el historial.</p>
              ) : (
                <button type="button" className="n-button g-older" onClick={() => go(current + 1)}>
                  Más antiguos · {to + 1}–{Math.min(list.length, to + size)} ›
                </button>
              ))}
          </>
        );
      }}
    </PanelLayout>
  );
}
