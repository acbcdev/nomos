import { useState } from "react";
import { matches, qtyText } from "../data";
import {
  Admin,
  Head,
  MoveDialog,
  MoveRow,
  needAdjust,
  needWrite,
  State,
  type Request,
  type VariantProps,
} from "../parts";

type Filter = "all" | "out" | "in";
const filters: [Filter, string][] = [
  ["all", "Todos"],
  ["out", "Por reponer"],
  ["in", "Con existencias"],
];

// Panel: every article in one list on the left; the chosen one gets its ficha (saldo, actions, movements) on
// the right, same pattern as Inicio and Encargos. Nothing selected → Resumen.
export function Panel({ stock, perms, online }: VariantProps) {
  const [admin, setAdmin] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [request, setRequest] = useState<Request>(null);
  const { items, out, pending } = stock;
  const shown = items.filter(
    (i) => matches(i, query) && (filter === "all" || (filter === "out" ? i.qty === 0 : i.qty > 0)),
  );
  const item = items.find((i) => i.id === selected);

  if (admin)
    return (
      <div className="n-page">
        <Admin onBack={() => setAdmin(false)} />
      </div>
    );
  return (
    <div className="n-page">
      <Head perms={perms} admin={() => setAdmin(true)} />
      <div className="i-panel">
        <section className="n-section" aria-labelledby="p-list">
          <header className="n-section-head">
            <h2 id="p-list">Existencias</h2>
            <span className="n-count">
              {shown.length} de {items.length}
            </span>
            <div className="n-filter" role="group" aria-label="Estado de existencias">
              {filters.map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={filter === key}
                  onClick={() => setFilter(key)}
                >
                  {label}
                </button>
              ))}
            </div>
          </header>
          <input
            className="i-in i-search i-search-full"
            type="search"
            aria-label="Buscar artículo"
            placeholder="Buscar artículo…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {shown.length === 0 ? (
            <p className="i-empty">No encontramos artículos con estos filtros.</p>
          ) : (
            <ul className="i-rows">
              {shown.map((i) => (
                <li key={i.id}>
                  <button
                    type="button"
                    className="i-pick"
                    aria-pressed={selected === i.id}
                    data-dim={(selected && selected !== i.id) || undefined}
                    onClick={() => setSelected(selected === i.id ? null : i.id)}
                  >
                    <span className="i-name">
                      {i.name}
                      <State item={i} />
                    </span>
                    <span className="n-amount i-qty">{qtyText(i.qty, i.unit)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <aside
          className="i-side"
          aria-label={item ? `Ficha de ${item.name}` : "Resumen de Inventario"}
        >
          {item ? (
            <div className="i-ficha">
              <p className="n-eyebrow">{item.finished ? "Producto terminado" : "Ingrediente"}</p>
              <h2 className="i-ficha-name">{item.name}</h2>
              <p className="i-big n-amount">{qtyText(item.qty, item.unit)}</p>
              <State item={item} />
              <p className="n-help">
                {online ? "Saldo confirmado." : "Último saldo confirmado."}
                {item.moves.some((m) => m.pending) && " Las entradas pendientes no lo cambian."}
              </p>
              <div className="i-acts i-acts-ficha">
                {perms.write && (
                  <button
                    type="button"
                    className="n-primary"
                    onClick={() => setRequest({ mode: "entry", item })}
                  >
                    Registrar entrada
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
              </div>
              {!perms.write && <p className="n-help">{needWrite}</p>}
              {perms.write && !perms.adjust && <p className="n-help">{needAdjust}</p>}
              <h3 className="i-sub">Movimientos</h3>
              {item.moves.length === 0 ? (
                <p className="i-empty">Sin movimientos todavía.</p>
              ) : (
                <ul className="i-moves">
                  {item.moves.map((move) => (
                    <MoveRow
                      key={move.id}
                      move={move}
                      item={item}
                      online={online}
                      onSync={() => stock.sync(item.id, move.id)}
                    />
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <div className="i-resumen">
              <p className="n-eyebrow">Por reponer</p>
              {out.length === 0 ? (
                <p className="n-help">No hay artículos agotados.</p>
              ) : (
                <ul className="i-brief">
                  {out.map((i) => (
                    <li key={i.id}>
                      <button type="button" onClick={() => setSelected(i.id)}>
                        {i.name}
                        <span aria-hidden="true">→</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <p className="n-eyebrow">Por sincronizar</p>
              {pending.length === 0 ? (
                <p className="n-help">Todo está sincronizado.</p>
              ) : (
                <ul className="i-brief">
                  {pending.map(({ item: i, move }) => (
                    <li key={move.id}>
                      <button type="button" onClick={() => setSelected(i.id)}>
                        {i.name} · {qtyText(move.qty, i.unit)}
                        <span aria-hidden="true">→</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <p className="n-help">Elige un artículo para ver su saldo y movimientos.</p>
            </div>
          )}
        </aside>
      </div>
      <MoveDialog
        request={request}
        onClose={() => setRequest(null)}
        stock={stock}
        online={online}
      />
    </div>
  );
}
