import type { ComponentType } from "react";
import { money } from "../marco/demo";
import {
  Advance,
  Client,
  Note,
  SaveBar,
  Stepper,
  useDraft,
  When,
  type CreateProps,
  type DraftApi,
} from "../parts";

// Round 2: one encargo panel on the right, three ways to pick products on the left.
export function Builder({
  Picker,
  ...props
}: CreateProps & { Picker: ComponentType<{ draft: DraftApi }> }) {
  const draft = useDraft();
  const { d, setQty, lines, total } = draft;
  return (
    <div className="e-split">
      <section className="n-section" aria-labelledby="c-prod">
        <header className="n-section-head">
          <h2 id="c-prod">Productos</h2>
          <p className="n-count">
            {lines.length ? `${lines.length} en el encargo` : "Ninguno aún"}
          </p>
        </header>
        <Picker draft={draft} />
      </section>
      <aside className="e-panel h-detail" aria-label="Encargo">
        <p className="n-eyebrow">Encargo</p>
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
    </div>
  );
}
