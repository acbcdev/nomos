import { money } from "../marco/demo";
import { Explorar } from "./Pickers";
import { Advance, Client, Note, SaveBar, Stepper, useDraft, When, type CreateProps } from "./parts";

// Two grid children (picker + encargo panel): the parent decides the frame they sit in.
export function Builder(props: CreateProps) {
  const draft = useDraft();
  const { d, setQty, lines, total } = draft;
  return (
    <>
      <section className="n-section" aria-labelledby="c-prod">
        <header className="n-section-head">
          <h2 id="c-prod" tabIndex={-1}>
            Productos
          </h2>
          <p className="n-count">
            {lines.length ? `${lines.length} en el encargo` : "Ninguno aún"}
          </p>
          <button className="n-button e-cancel" onClick={props.onCancel}>
            Cancelar
          </button>
        </header>
        <Explorar draft={draft} />
      </section>
      <aside className="e-panel h-detail" aria-label="Nuevo encargo">
        <p className="n-eyebrow">Nuevo encargo</p>
        {lines.length ? (
          <ul className="e-prods e-prods-panel">
            {lines.map((l) => (
              <li key={l.name}>
                <p>{l.name}</p>
                <Stepper name={l.name} qty={d.qty[l.name]} set={(n) => setQty(l.name, n)} />
                <span className="n-amount e-sub">{money(l.amount)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="h-empty">Elige productos para armar el encargo.</p>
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
    </>
  );
}
