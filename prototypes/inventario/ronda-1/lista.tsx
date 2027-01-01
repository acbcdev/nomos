import { useState } from "react";
import { matches, qtyText } from "../data";
import {
  Admin,
  EntryForm,
  Head,
  MoveDialog,
  MoveRow,
  needAdjust,
  type Request,
  type VariantProps,
} from "../parts";

// Lista: one column, grouped by what needs doing. «Por reponer» replenishes in place (the row opens a form);
// everything else is a quiet list with Entrada / Ajustar per row.
export function Lista({ stock, perms, online }: VariantProps) {
  const [admin, setAdmin] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [request, setRequest] = useState<Request>(null);
  const { out, pending, items } = stock;
  const stocked = items.filter((i) => i.qty > 0 && matches(i, query));

  if (admin)
    return (
      <div className="n-page">
        <Admin onBack={() => setAdmin(false)} />
      </div>
    );
  return (
    <div className="n-page">
      <Head perms={perms} admin={() => setAdmin(true)} />
      <p className="i-summary">
        <b>
          {out.length} {out.length === 1 ? "artículo" : "artículos"}
        </b>{" "}
        por reponer
        {pending.length > 0 && (
          <>
            {" "}
            y{" "}
            <b>
              {pending.length} {pending.length === 1 ? "entrada" : "entradas"}
            </b>{" "}
            por sincronizar
          </>
        )}
        .
      </p>

      {pending.length > 0 && (
        <section className="n-section" aria-labelledby="l-pending">
          <header className="n-section-head">
            <h2 id="l-pending">Por sincronizar</h2>
            <span className="n-count">{pending.length}</span>
          </header>
          <ul className="i-moves">
            {pending.map(({ item, move }) => (
              <MoveRow
                key={move.id}
                move={move}
                item={item}
                online={online}
                onSync={() => stock.sync(item.id, move.id)}
              />
            ))}
          </ul>
        </section>
      )}

      <section className="n-section" aria-labelledby="l-out">
        <header className="n-section-head">
          <h2 id="l-out">Por reponer</h2>
          <span className="n-count">{out.length}</span>
        </header>
        {out.length === 0 ? (
          <p className="i-empty">No hay artículos agotados.</p>
        ) : (
          <ul className="i-rows">
            {out.map((item) => (
              <li key={item.id} className="i-item" data-open={open === item.id || undefined}>
                <div className="i-line">
                  <span className="i-name">
                    {item.name}
                    <small>{item.finished ? "Producto terminado" : "Ingrediente"}</small>
                  </span>
                  <span className="n-state" data-tone="warn">
                    Sin existencias
                  </span>
                  {perms.write && (
                    <button
                      type="button"
                      className="n-button"
                      aria-expanded={open === item.id}
                      onClick={() => setOpen(open === item.id ? null : item.id)}
                    >
                      {open === item.id ? "Cancelar" : "Reponer"}
                    </button>
                  )}
                </div>
                {open === item.id && (
                  <div className="i-inline">
                    <EntryForm
                      stock={stock}
                      online={online}
                      fixed={item}
                      onDone={() => setOpen(null)}
                      autoFocus
                    />
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="n-section" aria-labelledby="l-stock">
        <header className="n-section-head">
          <h2 id="l-stock">Con existencias</h2>
          <span className="n-count">{stocked.length}</span>
          <input
            className="i-in i-search"
            type="search"
            aria-label="Buscar artículo"
            placeholder="Buscar artículo…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </header>
        {stocked.length === 0 ? (
          <p className="i-empty">No encontramos artículos con esa búsqueda.</p>
        ) : (
          <ul className="i-rows">
            {stocked.map((item) => (
              <li key={item.id} className="i-item">
                <div className="i-line">
                  <span className="i-name">
                    {item.name}
                    <small>{item.finished ? "Producto terminado" : "Ingrediente"}</small>
                  </span>
                  <span className="n-amount i-qty">{qtyText(item.qty, item.unit)}</span>
                  <span className="i-acts">
                    {perms.write && (
                      <button
                        type="button"
                        className="n-button"
                        onClick={() => setRequest({ mode: "entry", item })}
                      >
                        Entrada
                      </button>
                    )}
                    {perms.adjust && (
                      <button
                        type="button"
                        className="n-button"
                        onClick={() => setRequest({ mode: "adjust", item })}
                      >
                        Ajustar
                      </button>
                    )}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
        {perms.write && !perms.adjust && <p className="n-help">{needAdjust}</p>}
      </section>
      <MoveDialog
        request={request}
        onClose={() => setRequest(null)}
        stock={stock}
        online={online}
      />
    </div>
  );
}
