import { useState } from "react";
import { Blocked, Days, Detail, Head, NewForm, RowBody, Strip, type VariantProps } from "../parts";

// Libro: the composer is the top of the page, always open; the history reads below it and a row opens in place
// (one at a time) with its comprobante, state and link. Capture and history share one column.
export function Libro({ g, perms, online }: VariantProps) {
  const [open, setOpen] = useState<string | null>(null);
  if (!perms.write) return <Blocked />;
  return (
    <div className="n-page g-libro">
      <Head />
      <section className="g-composer" aria-labelledby="g-new">
        <h2 id="g-new" className="n-eyebrow">
          Nuevo gasto
        </h2>
        <NewForm g={g} perms={perms} online={online} />
      </section>
      <Strip g={g} online={online} />
      <Days
        list={g.expenses}
        row={(x) => (
          <li
            key={x.id}
            className="g-item"
            data-pending={x.pending || undefined}
            data-new={x.at === "Ahora" || undefined}
          >
            <button
              type="button"
              className="g-row"
              aria-expanded={open === x.id}
              onClick={() => setOpen(open === x.id ? null : x.id)}
            >
              <RowBody x={x} />
            </button>
            {open === x.id && (
              <div className="g-open">
                <Detail x={x} g={g} perms={perms} online={online} />
              </div>
            )}
          </li>
        )}
      />
    </div>
  );
}
