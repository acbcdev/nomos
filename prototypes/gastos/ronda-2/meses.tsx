import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { money } from "../../marco/demo";
import { monthOf } from "../data";
import { Days, narrow, Tools, type Filter, type VariantProps } from "../parts";
import { PanelLayout } from "../panel-layout";

// Meses: the history is one calendar month at a time, with its count and total, and ‹ › to move between months.
// Searching or filtering leaves the month and looks across the whole history.
export function Meses(props: VariantProps) {
  const { g } = props;
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [index, setIndex] = useState(0);
  const months = [...new Set(g.expenses.map((x) => monthOf(x.ago)))]; // newest first
  const searching = q.trim() !== "" || filter !== "all";
  const list = searching
    ? narrow(g.expenses, q, filter)
    : g.expenses.filter((x) => monthOf(x.ago) === months[index]);
  const total = list.reduce((sum, x) => sum + x.amount, 0);
  return (
    <PanelLayout {...props}>
      {(row) => (
        <>
          <Tools g={g} q={q} setQ={setQ} filter={filter} setFilter={setFilter} />
          {months.length > 0 && (
            <div className="g-month">
              {searching ? (
                <p>
                  <b>
                    {list.length} {list.length === 1 ? "resultado" : "resultados"}
                  </b>
                  <small>En todo el historial · {money(total)}</small>
                </p>
              ) : (
                <>
                  <button
                    type="button"
                    className="n-icon"
                    aria-label="Mes anterior"
                    disabled={index >= months.length - 1}
                    onClick={() => setIndex(index + 1)}
                  >
                    <ChevronLeft size={18} aria-hidden="true" />
                  </button>
                  <p>
                    <b>{months[index]}</b>
                    <small>
                      {list.length} {list.length === 1 ? "gasto" : "gastos"} · {money(total)}
                    </small>
                  </p>
                  <button
                    type="button"
                    className="n-icon"
                    aria-label="Mes siguiente"
                    disabled={index === 0}
                    onClick={() => setIndex(index - 1)}
                  >
                    <ChevronRight size={18} aria-hidden="true" />
                  </button>
                </>
              )}
            </div>
          )}
          <Days list={list} row={row} empty={searching ? "Ningún gasto coincide." : undefined} />
        </>
      )}
    </PanelLayout>
  );
}
