import { useState } from "react";
import { when } from "../data";
import { Days, narrow, Tools, type Filter, type VariantProps } from "../parts";
import { PanelLayout } from "../panel-layout";

// Más: one continuous list. It shows the newest ~20 gastos (always whole days) and «Ver días anteriores» adds
// the next batch below. Search and filters always run over the whole history.
const STEP = 20;

export function Mas(props: VariantProps) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [limit, setLimit] = useState(STEP);
  return (
    <PanelLayout {...props}>
      {(row) => {
        const list = narrow(props.g.expenses, q, filter);
        let end = Math.min(limit, list.length);
        while (end < list.length && when(list[end].at).day === when(list[end - 1].at).day) end++;
        return (
          <>
            <Tools
              g={props.g}
              q={q}
              setQ={(v) => (setQ(v), setLimit(STEP))}
              filter={filter}
              setFilter={(f) => (setFilter(f), setLimit(STEP))}
            />
            <Days
              list={list.slice(0, end)}
              row={row}
              empty={list.length ? undefined : "Ningún gasto coincide."}
            />
            {list.length > STEP && (
              <p className="g-more">
                {end < list.length && (
                  <button type="button" className="n-button" onClick={() => setLimit(end + STEP)}>
                    Ver días anteriores
                  </button>
                )}
                <span className="n-help">
                  {end < list.length
                    ? `Mostrando ${end} de ${list.length} gastos.`
                    : `Mostrando los ${list.length} gastos.`}
                </span>
              </p>
            )}
          </>
        );
      }}
    </PanelLayout>
  );
}
