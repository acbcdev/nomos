import { useState } from "react";
import { money } from "../../marco/demo";
import { matches, qtyText, unitLabel } from "../data";
import {
  Admin,
  Head,
  MoveDialog,
  needAdjust,
  needWrite,
  State,
  type Request,
  type VariantProps,
} from "../parts";

// Recibo: when a delivery arrives you don't open one form per article. Every row has a «Llegó» field;
// fill what came, then register it all at once. Reading stock and receiving it are the same table.
const num = (text: string) => Number(text.replace(",", "."));
type Row = { qty: string; amount: string };

export function Recibo({ stock, perms, online }: VariantProps) {
  const [admin, setAdmin] = useState(false);
  const [query, setQuery] = useState("");
  const [rows, setRows] = useState<Record<string, Row>>({});
  const [request, setRequest] = useState<Request>(null);
  const { items, pending } = stock;
  const sorted = [...items]
    .filter((i) => matches(i, query))
    .sort((a, b) => Number(b.qty === 0) - Number(a.qty === 0));
  const set = (id: string, patch: Partial<Row>) =>
    setRows((r) => ({ ...r, [id]: { ...(r[id] ?? { qty: "", amount: "" }), ...patch } }));
  const filled = items.filter((i) => num(rows[i.id]?.qty ?? "") > 0);
  const paid = filled.reduce((sum, i) => sum + (num(rows[i.id]?.amount ?? "") || 0), 0);

  function submit() {
    for (const i of filled) {
      const row = rows[i.id];
      stock.record(i.id, num(row.qty), num(row.amount) > 0 ? num(row.amount) : undefined);
    }
    stock.say(
      online
        ? `${filled.length} ${filled.length === 1 ? "entrada registrada" : "entradas registradas"}.`
        : `${filled.length} guardadas en este celular. Los saldos cambian al sincronizar.`,
    );
    setRows({});
  }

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
            Ajustar existencias
          </button>
        )}
      </Head>

      {pending.length > 0 && (
        <p className="i-strip">
          <span className="n-state" data-tone="warn">
            {pending.length} {pending.length === 1 ? "entrada" : "entradas"} por sincronizar
          </span>
          <button
            type="button"
            className="n-button"
            disabled={!online}
            onClick={() => pending.forEach(({ item, move }) => stock.sync(item.id, move.id))}
          >
            {online ? "Sincronizar" : "Sin conexión"}
          </button>
        </p>
      )}

      <section className="n-section" aria-labelledby="r-title">
        <header className="n-section-head">
          <h2 id="r-title">Existencias y recibo</h2>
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

        {perms.write && (
          <div className="i-bill" data-ready={filled.length > 0 || undefined}>
            <p>
              {filled.length === 0
                ? "Escribe lo que llegó en cada artículo y registra todo junto."
                : `${filled.length} ${filled.length === 1 ? "artículo" : "artículos"}${paid ? ` · ${money(paid)} pagados` : ""}`}
            </p>
            {filled.length > 0 && (
              <button type="button" className="n-button" onClick={() => setRows({})}>
                Limpiar
              </button>
            )}
            <button
              type="button"
              className="n-primary"
              disabled={filled.length === 0}
              onClick={submit}
            >
              {online ? "Registrar entradas" : "Guardar en este celular"}
            </button>
          </div>
        )}

        <div className="i-table" role="table" aria-label="Existencias">
          <div className="i-tr i-th" role="row">
            <span role="columnheader">Artículo</span>
            <span role="columnheader" className="i-num">
              Saldo
            </span>
            {perms.write && (
              <>
                <span role="columnheader">Llegó</span>
                <span role="columnheader">Valor pagado</span>
              </>
            )}
          </div>
          {sorted.map((item) => {
            const row = rows[item.id] ?? { qty: "", amount: "" };
            const waiting = item.moves.filter((m) => m.pending);
            return (
              <div
                key={item.id}
                className="i-tr"
                role="row"
                data-out={item.qty === 0 || undefined}
                data-filled={num(row.qty) > 0 || undefined}
              >
                <span role="cell" className="i-name">
                  {item.name}
                  <State item={item} />
                </span>
                <span role="cell" className="i-num n-amount">
                  {qtyText(item.qty, item.unit)}
                  {waiting.length > 0 && (
                    <small>
                      +{" "}
                      {qtyText(
                        waiting.reduce((s, m) => s + m.qty, 0),
                        item.unit,
                      )}{" "}
                      por sincronizar
                    </small>
                  )}
                </span>
                {perms.write && (
                  <>
                    <span role="cell" className="i-cell">
                      <input
                        className="i-in"
                        inputMode="decimal"
                        autoComplete="off"
                        aria-label={`Llegó de ${item.name} (${unitLabel(item.unit)})`}
                        placeholder={unitLabel(item.unit)}
                        value={row.qty}
                        onChange={(e) => set(item.id, { qty: e.target.value })}
                      />
                    </span>
                    <span role="cell" className="i-cell">
                      <input
                        className="i-in"
                        inputMode="numeric"
                        autoComplete="off"
                        aria-label={`Valor pagado de ${item.name}`}
                        placeholder="$"
                        value={row.amount}
                        onChange={(e) =>
                          set(item.id, { amount: e.target.value.replace(/\D/g, "") })
                        }
                      />
                    </span>
                  </>
                )}
              </div>
            );
          })}
        </div>
        {!perms.write && <p className="n-help">{needWrite} Puedes consultar existencias.</p>}
        {perms.write && !perms.adjust && <p className="n-help">{needAdjust}</p>}
        {perms.write && !online && (
          <p className="n-help">
            Sin conexión: lo que registres queda «Por sincronizar» y el saldo no cambia hasta
            enviarlo.
          </p>
        )}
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
