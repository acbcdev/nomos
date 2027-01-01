import { useState } from "react";
import { dayGroup, matches, qtyText, recency } from "../data";
import { Admin, Head, MoveDialog, MoveRow, type Request, type VariantProps } from "../parts";

// Diario: time-centred. The page is today's ledger (what came in, what was lost), newest first, with the
// two actions on top; current balances sit beside it as a compact side list.
export function Diario({ stock, perms, online }: VariantProps) {
  const [admin, setAdmin] = useState(false);
  const [query, setQuery] = useState("");
  const [request, setRequest] = useState<Request>(null);
  const { items } = stock;
  const ledger = items
    .flatMap((item) => item.moves.map((move) => ({ item, move })))
    .sort((a, b) => recency(b.move.at) - recency(a.move.at));
  const days = ["Hoy", "Ayer", "Antes"].map(
    (day) => [day, ledger.filter(({ move }) => dayGroup(move.at) === day)] as const,
  );
  const balances = [...items]
    .filter((i) => matches(i, query))
    .sort((a, b) => Number(b.qty === 0) - Number(a.qty === 0));

  if (admin)
    return (
      <div className="n-page">
        <Admin onBack={() => setAdmin(false)} />
      </div>
    );
  return (
    <div className="n-page">
      <Head perms={perms} admin={() => setAdmin(true)}>
        {perms.adjust && (
          <button type="button" className="n-button" onClick={() => setRequest({ mode: "adjust" })}>
            Ajustar
          </button>
        )}
        {perms.write && (
          <button type="button" className="n-primary" onClick={() => setRequest({ mode: "entry" })}>
            Registrar entrada
          </button>
        )}
      </Head>
      <div className="i-panel">
        <div>
          {days.map(([day, list]) =>
            list.length === 0 ? null : (
              <section key={day} className="n-section" aria-label={day}>
                <header className="n-section-head">
                  <h2>{day}</h2>
                  <span className="n-count">{list.length}</span>
                </header>
                <ul className="i-moves">
                  {list.map(({ item, move }) => (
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
            ),
          )}
        </div>
        <aside className="i-side" aria-label="Saldos">
          <p className="n-eyebrow">Saldos</p>
          <input
            className="i-in i-search i-search-full"
            type="search"
            aria-label="Buscar artículo"
            placeholder="Buscar artículo…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <ul className="i-balances">
            {balances.map((item) => (
              <li key={item.id} data-out={item.qty === 0 || undefined}>
                {perms.write ? (
                  <button type="button" onClick={() => setRequest({ mode: "entry", item })}>
                    <span>{item.name}</span>
                    <span className="n-amount">
                      {item.qty === 0 ? "Agotado" : qtyText(item.qty, item.unit)}
                    </span>
                    <span className="i-hint" aria-hidden="true">
                      + Entrada
                    </span>
                  </button>
                ) : (
                  <p>
                    <span>{item.name}</span>
                    <span className="n-amount">
                      {item.qty === 0 ? "Agotado" : qtyText(item.qty, item.unit)}
                    </span>
                  </p>
                )}
              </li>
            ))}
          </ul>
          {perms.write && <p className="n-help">Toca un saldo para registrar su entrada.</p>}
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
