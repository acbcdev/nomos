import { useState, type FormEvent } from "react";
import { unitLabel, type Item, type Stock } from "../data";
import { Days, entriesOf, SaldoLine, SaldoList, SyncStrip } from "../ledger";
import { Admin, Head, MoveDialog, needWrite, type Request, type VariantProps } from "../parts";

// EnFila: no dialog for the usual case. «+» on a balance opens the entry in that very row; Enter registers it
// and the new line drops in at the top of the ledger on the left.
const num = (text: string) => Number(text.replace(",", "."));

function RowEntry({
  item,
  stock,
  online,
  onDone,
}: {
  item: Item;
  stock: Stock;
  online: boolean;
  onDone: () => void;
}) {
  const [qty, setQty] = useState("");
  const [amount, setAmount] = useState("");
  const [tried, setTried] = useState(false);
  const bad = !(num(qty) > 0);
  function submit(event: FormEvent) {
    event.preventDefault();
    setTried(true);
    if (bad) return;
    stock.record(item.id, num(qty), num(amount) > 0 ? num(amount) : undefined);
    onDone();
  }
  return (
    <form className="d-rowform" onSubmit={submit} noValidate>
      <input
        className="i-in"
        inputMode="decimal"
        autoComplete="off"
        autoFocus
        aria-label={`Cantidad de ${item.name} (${unitLabel(item.unit)})`}
        aria-invalid={tried && bad}
        placeholder={unitLabel(item.unit)}
        value={qty}
        onChange={(e) => setQty(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && onDone()}
      />
      <input
        className="i-in"
        inputMode="numeric"
        autoComplete="off"
        aria-label={`Valor pagado de ${item.name}`}
        placeholder="$ (opcional)"
        value={amount}
        onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))}
        onKeyDown={(e) => e.key === "Escape" && onDone()}
      />
      <button type="submit" className="n-primary">
        {online ? "Registrar" : "Guardar"}
      </button>
      <button type="button" className="n-button" onClick={onDone}>
        Cancelar
      </button>
      {tried && bad && (
        <p className="n-help" data-error>
          Escribe una cantidad mayor que cero.
        </p>
      )}
      {!online && <p className="n-help">Sin conexión: queda «Por sincronizar» en este celular.</p>}
    </form>
  );
}

export function EnFila({ stock, perms, online }: VariantProps) {
  const [admin, setAdmin] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [request, setRequest] = useState<Request>(null);
  const { items } = stock;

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
      </Head>
      <div className="d-duo">
        <div>
          <SyncStrip stock={stock} online={online} />
          <Days entries={entriesOf(items)} stock={stock} online={online} />
        </div>
        <aside className="i-side" aria-label="Saldos">
          <SaldoList
            items={items}
            row={(i) => (
              <>
                <div className="d-s-row" data-open={open === i.id || undefined}>
                  <SaldoLine item={i} />
                  {perms.write && (
                    <button
                      type="button"
                      className="d-plus"
                      aria-label={`Registrar entrada de ${i.name}`}
                      aria-expanded={open === i.id}
                      onClick={() => setOpen(open === i.id ? null : i.id)}
                    >
                      +
                    </button>
                  )}
                </div>
                {open === i.id && (
                  <RowEntry item={i} stock={stock} online={online} onDone={() => setOpen(null)} />
                )}
              </>
            )}
          />
          {!perms.write && <p className="n-help">{needWrite} Puedes consultar existencias.</p>}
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
