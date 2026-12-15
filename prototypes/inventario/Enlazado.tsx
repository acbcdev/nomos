import { useState } from "react";
import { qtyText } from "./data";
import { Days, entriesOf, SaldoLine, SaldoList, SyncStrip } from "./ledger";
import { Admin, Head, MoveDialog, needAdjust, type Request, type VariantProps } from "./parts";

// Enlazado: the two halves talk to each other. Pick a balance on the right and the ledger on the left becomes
// that article's history, with its saldo and actions on top. Pick it again (or «Ver todo») to get everything back.
export function Enlazado({ stock, perms, online }: VariantProps) {
  const [admin, setAdmin] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [request, setRequest] = useState<Request>(null);
  const { items } = stock;
  const item = items.find((i) => i.id === selected);
  const entries = entriesOf(items).filter((e) => !item || e.item.id === item.id);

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
      <div className="d-duo">
        <div>
          {item ? (
            <section className="d-ficha" aria-label={`Ficha de ${item.name}`}>
              <div>
                <p className="n-eyebrow">{item.finished ? "Producto terminado" : "Ingrediente"}</p>
                <h2>{item.name}</h2>
                <p className="n-amount d-ficha-qty" data-out={item.qty === 0 || undefined}>
                  {item.qty === 0 ? "Agotado" : qtyText(item.qty, item.unit)}
                </p>
              </div>
              <div className="d-ficha-acts">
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
                <button type="button" className="i-quiet" onClick={() => setSelected(null)}>
                  Ver todo
                </button>
              </div>
              {perms.write && !perms.adjust && <p className="n-help">{needAdjust}</p>}
            </section>
          ) : (
            <SyncStrip stock={stock} online={online} />
          )}
          <Days
            entries={entries}
            stock={stock}
            online={online}
            empty="Este artículo no tiene movimientos todavía."
          />
        </div>

        <aside className="i-side" aria-label="Saldos">
          <SaldoList
            items={items}
            row={(i) => (
              <button
                type="button"
                className="d-s-row"
                aria-pressed={selected === i.id}
                onClick={() => setSelected(selected === i.id ? null : i.id)}
              >
                <SaldoLine item={i} />
              </button>
            )}
          />
          <p className="n-help">Toca un artículo para ver solo su historial.</p>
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
