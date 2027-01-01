import { useState } from "react";
import { matches, qtyText } from "../data";
import {
  Admin,
  AdjustForm,
  EntryForm,
  Head,
  MoveRow,
  needAdjust,
  needWrite,
  State,
  type VariantProps,
} from "../parts";

const adjustments = ["Merma", "Sobrante", "Devolución"];
type Tab = "entrada" | "ajuste" | "existencias";

// Tareas: the page opens on what you came to do. Entrada and Ajuste are forms in the page itself, next to
// the movements they produce; Existencias is the read-only table behind the third tab.
export function Tareas({ stock, perms, online }: VariantProps) {
  const [admin, setAdmin] = useState(false);
  const [tab, setTab] = useState<Tab>(perms.write ? "entrada" : "existencias");
  const [start, setStart] = useState<string>();
  const [query, setQuery] = useState("");
  const { items, pending } = stock;
  const feed = items
    .flatMap((item) => item.moves.map((move) => ({ item, move })))
    .filter(({ move }) => tab !== "ajuste" || adjustments.includes(move.kind))
    .sort(
      (a, b) =>
        Number(!!b.move.pending) - Number(!!a.move.pending) ||
        Number(b.move.at === "Ahora") - Number(a.move.at === "Ahora"),
    )
    .slice(0, 6);
  const tabs: [Tab, string][] = [
    ["entrada", "Entrada"],
    ["ajuste", "Ajuste"],
    ["existencias", "Existencias"],
  ];

  if (admin)
    return (
      <div className="n-page">
        <Admin onBack={() => setAdmin(false)} />
      </div>
    );
  return (
    <div className="n-page">
      <Head perms={perms} admin={() => setAdmin(true)} />
      <div className="n-filter i-tabs" role="tablist" aria-label="Tareas de Inventario">
        {tabs.map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            aria-pressed={tab === key}
            onClick={() => setTab(key)}
          >
            {label}
            {key === "entrada" && pending.length > 0 && (
              <span className="i-badge">{pending.length}</span>
            )}
          </button>
        ))}
      </div>

      {tab === "existencias" ? (
        <section className="n-section" aria-labelledby="t-stock">
          <header className="n-section-head">
            <h2 id="t-stock">Existencias</h2>
            <span className="n-count">{items.length}</span>
            <input
              className="i-in i-search"
              type="search"
              aria-label="Buscar artículo"
              placeholder="Buscar artículo…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </header>
          <ul className="i-rows">
            {[...items]
              .filter((i) => matches(i, query))
              .sort((a, b) => Number(b.qty === 0) - Number(a.qty === 0))
              .map((item) => (
                <li key={item.id} className="i-item">
                  <div className="i-line">
                    <span className="i-name">
                      {item.name}
                      <State item={item} />
                    </span>
                    <span className="n-amount i-qty">{qtyText(item.qty, item.unit)}</span>
                    {perms.write && item.qty === 0 && (
                      <button
                        type="button"
                        className="n-button"
                        onClick={() => {
                          setStart(item.id);
                          setTab("entrada");
                        }}
                      >
                        Reponer
                      </button>
                    )}
                  </div>
                </li>
              ))}
          </ul>
        </section>
      ) : (
        <div className="i-task">
          <section className="n-section" aria-labelledby="t-form">
            <header className="n-section-head">
              <h2 id="t-form">{tab === "entrada" ? "Registrar entrada" : "Ajustar existencias"}</h2>
            </header>
            {tab === "entrada" ? (
              perms.write ? (
                <EntryForm key={start} stock={stock} online={online} start={start} />
              ) : (
                <p className="i-empty">{needWrite}</p>
              )
            ) : perms.adjust ? (
              <AdjustForm stock={stock} online={online} />
            ) : (
              <p className="i-empty">{needAdjust}</p>
            )}
          </section>
          <section className="n-section" aria-labelledby="t-feed">
            <header className="n-section-head">
              <h2 id="t-feed">{tab === "entrada" ? "Últimos movimientos" : "Últimos ajustes"}</h2>
            </header>
            {feed.length === 0 ? (
              <p className="i-empty">Todavía no hay movimientos.</p>
            ) : (
              <ul className="i-moves">
                {feed.map(({ item, move }) => (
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
          </section>
        </div>
      )}
    </div>
  );
}
