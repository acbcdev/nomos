import { useState } from "react";
import { money } from "../../marco/demo";
import { dayLabel } from "../data";
import { Days, entriesOf, isEntry, SaldoLine, SaldoList, spentOf } from "../ledger";
import { Admin, Head, MoveDialog, type Request, type VariantProps } from "../parts";

// Tablero: three answers before the detail: what to replenish, what to sync, what was spent today.
// Under it, the same two halves: ledger left, balances right (a tap there opens the entry for that article).
export function Tablero({ stock, perms, online }: VariantProps) {
  const [admin, setAdmin] = useState(false);
  const [request, setRequest] = useState<Request>(null);
  const { items, out, pending } = stock;
  const all = entriesOf(items);
  const today = all.filter((e) => dayLabel(e.move.at) === "Hoy");
  const names = out.map((i) => i.name);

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

      <dl className="d-board" aria-label="Resumen">
        <div data-tone={out.length ? "warn" : undefined}>
          <dt>Por reponer</dt>
          <dd className="n-amount">{out.length}</dd>
          <p>{names.length ? names.join(", ") : "Nada agotado."}</p>
        </div>
        <div data-tone={pending.length ? "warn" : undefined}>
          <dt>Por sincronizar</dt>
          <dd className="n-amount">{pending.length}</dd>
          {pending.length ? (
            <button
              type="button"
              className="d-link"
              disabled={!online}
              onClick={() => pending.forEach(({ item, move }) => stock.sync(item.id, move.id))}
            >
              {online ? "Sincronizar todo" : "Sin conexión"}
            </button>
          ) : (
            <p>Todo al día.</p>
          )}
        </div>
        <div>
          <dt>Compras de hoy</dt>
          <dd className="n-amount">{money(spentOf(today))}</dd>
          <p>
            {today.filter(isEntry).length}{" "}
            {today.filter(isEntry).length === 1 ? "entrada" : "entradas"}
          </p>
        </div>
      </dl>

      <div className="d-duo">
        <div>
          <Days entries={all} stock={stock} online={online} />
        </div>
        <aside className="i-side" aria-label="Saldos">
          <SaldoList
            items={items}
            row={(i) =>
              perms.write ? (
                <button
                  type="button"
                  className="d-s-row"
                  onClick={() => setRequest({ mode: "entry", item: i })}
                >
                  <SaldoLine item={i} />
                  <span className="i-hint" aria-hidden="true">
                    + Entrada
                  </span>
                </button>
              ) : (
                <p className="d-s-row">
                  <SaldoLine item={i} />
                </p>
              )
            }
          />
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
