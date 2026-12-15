import { useState } from "react";
import { matches } from "../data";
import { byDay, DayList, entriesOf, isEntry, Saldos, SyncStrip } from "../ledger";
import { Admin, Head, MoveDialog, type Request, type VariantProps } from "../parts";

type Filter = "all" | "in" | "out" | "pending";

// Libro: the ledger, full width and calm. Out-of-stock articles are chips above it (one tap to replenish);
// filters and a search answer «what happened to X»; balances sit behind one line.
export function Libro({ stock, perms, online }: VariantProps) {
  const [admin, setAdmin] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [request, setRequest] = useState<Request>(null);
  const { items, out, pending } = stock;
  const all = entriesOf(items);
  const shown = all.filter(
    (e) =>
      matches(e.item, query) &&
      (filter === "all" ||
        (filter === "pending" ? e.move.pending : filter === "in" ? isEntry(e) : !isEntry(e))),
  );
  const filters: [Filter, string][] = [
    ["all", "Todo"],
    ["in", "Entradas"],
    ["out", "Ajustes"],
    ["pending", `Por sincronizar${pending.length ? ` · ${pending.length}` : ""}`],
  ];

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

      <SyncStrip stock={stock} online={online} />

      {out.length > 0 && (
        <section className="d-out" aria-label="Por reponer">
          <p className="n-eyebrow">Por reponer</p>
          <ul>
            {out.map((item) => (
              <li key={item.id}>
                {perms.write ? (
                  <button
                    type="button"
                    className="d-chip"
                    aria-label={`Registrar entrada de ${item.name}`}
                    onClick={() => setRequest({ mode: "entry", item })}
                  >
                    {item.name} <span aria-hidden="true">+</span>
                  </button>
                ) : (
                  <span className="d-chip">{item.name}</span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="d-tools">
        <div className="n-filter" role="group" aria-label="Tipo de movimiento">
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
        <input
          className="i-in i-search"
          type="search"
          aria-label="Buscar artículo"
          placeholder="Buscar artículo…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <Saldos items={items} />

      {shown.length === 0 ? (
        <p className="i-empty">No hay movimientos con estos filtros.</p>
      ) : (
        byDay(shown)
          .reverse()
          .map(([day, list]) => (
            <section key={day} className="d-day" aria-label={day}>
              <h2>
                {day} <span className="n-count">{list.length}</span>
              </h2>
              <DayList entries={list} stock={stock} online={online} />
            </section>
          ))
      )}
      <MoveDialog
        request={request}
        onClose={() => setRequest(null)}
        stock={stock}
        online={online}
      />
    </div>
  );
}
