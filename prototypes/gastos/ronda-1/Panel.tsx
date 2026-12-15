import { useState } from "react";
import { money } from "../../marco/demo";
import { Blocked, Days, Detail, Head, NewForm, RowBody, Strip, type VariantProps } from "../parts";

// Panel: history on the left, a fixed panel on the right. Empty selection = «Nuevo gasto»; picking a row swaps
// the panel for that gasto's detail (and its link), «Nuevo gasto» brings the form back. Nothing opens in the list.
export function Panel({ g, perms, online }: VariantProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const x = g.expenses.find((item) => item.id === selected);
  if (!perms.write) return <Blocked />;
  return (
    <div className="n-page g-panel">
      <Head />
      <div className="g-duo">
        <div>
          <Strip g={g} online={online} />
          <Days
            list={g.expenses}
            row={(item) => (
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
            )}
          />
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
