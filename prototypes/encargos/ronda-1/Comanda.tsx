import { money } from "../marco/demo";
import {
  Advance,
  catalog,
  Client,
  Note,
  SaveBar,
  Stepper,
  useDraft,
  When,
  type CreateProps,
} from "../parts";

// Comanda: products lead. Tap the catalog like on a table; the encargo builds on the right.
export function Comanda(props: CreateProps) {
  const draft = useDraft();
  const { d, setQty, lines, total } = draft;
  return (
    <div className="e-split">
      <section className="n-section" aria-labelledby="c-prod">
        <header className="n-section-head">
          <h2 id="c-prod">Productos</h2>
          <p className="n-count">Toca para agregar</p>
        </header>
        <div className="e-tiles">
          {catalog.map(([name, price]) => (
            <button
              key={name}
              className="e-tile"
              data-on={d.qty[name] > 0 || undefined}
              aria-label={`Agregar ${name}, ${money(price)}`}
              onClick={() => setQty(name, (d.qty[name] ?? 0) + 1)}
            >
              <span>{name}</span>
              <small className="n-amount">{money(price)}</small>
              {d.qty[name] > 0 && (
                <b className="e-badge" aria-hidden="true">
                  {d.qty[name]}
                </b>
              )}
            </button>
          ))}
        </div>
      </section>
      <aside className="e-panel h-detail" aria-label="Encargo en curso">
        <p className="n-eyebrow">Encargo en curso</p>
        {lines.length ? (
          <ul className="e-prods e-prods-panel">
            {lines.map((l) => (
              <li key={l.name}>
                <p>{l.name}</p>
                <Stepper name={l.name} qty={l.qty} set={(n) => setQty(l.name, n)} />
                <span className="n-amount e-sub">{money(l.amount)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="h-empty">Aún sin productos. Cuéntalos con los botones de la izquierda.</p>
        )}
        <p className="n-total">
          Total <span className="n-amount">{money(total)}</span>
        </p>
        <div className="e-stack">
          <Client draft={draft} />
          <When draft={draft} />
          <Advance draft={draft} />
          <Note draft={draft} />
        </div>
        <SaveBar draft={draft} {...props} />
      </aside>
    </div>
  );
}
