import { useState, type ReactNode } from "react";
import { money } from "../marco/demo";
import type { Expense } from "./data";
import { Blocked, Detail, Head, NewForm, RowBody, Strip, type VariantProps } from "./parts";

// The Panel chosen in round 1: history on the left, a fixed panel on the right (form, or the picked gasto's
// detail). The three round-2 variants share it and only differ in how the left column handles volume.
export function PanelLayout({
  g,
  perms,
  online,
  children,
}: VariantProps & { children: (row: (x: Expense) => ReactNode) => ReactNode }) {
  const [selected, setSelected] = useState<string | null>(null);
  const x = g.expenses.find((item) => item.id === selected);
  if (!perms.write) return <Blocked />;
  const row = (item: Expense) => (
    <li key={item.id} data-new={item.at === "Ahora" || undefined}>
      <button
        type="button"
        className="g-row"
        aria-pressed={selected === item.id}
        onClick={() => setSelected(selected === item.id ? null : item.id)}
      >
        <RowBody x={item} />
      </button>
    </li>
  );
  return (
    <div className="n-page g-panel">
      <Head />
      <div className="g-duo">
        <div className="g-main">
          <Strip g={g} online={online} />
          {children(row)}
        </div>
        <aside className="g-side" aria-label={x ? `Gasto: ${x.concept}` : "Nuevo gasto"}>
          {x ? (
            <>
              <header className="g-side-head">
                <div>
                  <p className="n-eyebrow">Gasto</p>
                  <h2>{x.concept}</h2>
                  <p className="n-amount g-big">{money(x.amount)}</p>
                </div>
                <button type="button" className="i-quiet" onClick={() => setSelected(null)}>
                  Nuevo gasto
                </button>
              </header>
              <Detail x={x} g={g} perms={perms} online={online} />
            </>
          ) : (
            <>
              <h2 className="g-side-title">Nuevo gasto</h2>
              <NewForm g={g} perms={perms} online={online} />
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
