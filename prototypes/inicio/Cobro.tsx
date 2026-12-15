import { useEffect, useRef, useState, type MouseEvent } from "react";
import { Delete } from "lucide-react";
import { money } from "../marco/demo";
import { methods, type Method, type Payment, type Salon } from "./salon";

// Charge as a keypad sheet (chosen 2026-12-12). Efectivo uses the keypad and change;
// other methods are checked by hand in their app or terminal and keep a reference.
// ponytail: no live verification with Nequi/Bre-B/datáfono; add when an integration exists.
type ChargeTarget = { name: string; code?: string; lines: [string, number][]; total: number };

const bills = [1000, 2000, 5000, 10000, 20000, 50000, 100000];
// Likely tenders above the total: 48.500 → 49.000, 50.000, 60.000.
const tenders = (total: number) =>
  [...new Set(bills.map((b) => Math.ceil(total / b) * b))].filter((v) => v > total).slice(0, 3);
const digits = (value: string) => value.replace(/\D/g, "").replace(/^0+/, "").slice(0, 7);
const reference: Record<Exclude<Method, "Efectivo">, [string, string]> = {
  Nequi: ["Referencia de Nequi", "Revisa en la app de Nequi del negocio que llegó el pago."],
  "Bre-B": [
    "Referencia de la transferencia",
    "Revisa en el banco que llegó a la llave del negocio.",
  ],
  Tarjeta: ["Número de aprobación", "Usa el número del comprobante del datáfono."],
};
const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "000", "0"];

function useModal(onClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  }, []);
  return {
    ref,
    onClose,
    onClick: (event: MouseEvent) => event.target === event.currentTarget && ref.current?.close(),
  };
}

// Stand-in under the sheet so the panel doesn't go blank while paying.
function Holding({
  eyebrow,
  target,
}: {
  eyebrow: string;
  target: { name: string; total: number };
}) {
  return (
    <div className="h-detail">
      <header className="n-dialog-head">
        <div>
          <p className="n-eyebrow">{eyebrow}</p>
          <h2>{target.name}</h2>
        </div>
      </header>
      <p className="n-total">
        Total <span className="n-amount">{money(target.total)}</span>
      </p>
    </div>
  );
}

export function Charge({
  salon,
  target,
  onBack,
}: {
  // ponytail: only what it calls, so other prototypes (encargos) can charge without a full Salon.
  salon: Pick<Salon, "charge" | "chargeDraft">;
  target: ChargeTarget;
  onBack: () => void;
}) {
  const [method, setMethod] = useState<Method>("Efectivo");
  const [raw, setRaw] = useState("");
  const [ref, setRef] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const modal = useModal(onBack);
  const cash = method === "Efectivo";
  const ok = !cash || (!!raw && Number(raw) >= target.total);
  const diff = Number(raw) - target.total;
  const press = (key: string) => {
    setRaw((r) => digits(r + key));
    input.current?.focus();
  };
  return (
    <>
      <Holding eyebrow="Cobrando…" target={target} />
      <dialog {...modal} className="c-sheet" aria-label={`Cobrar ${target.name}`}>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (!ok) return;
            const payment: Payment = cash
              ? { method, received: Number(raw) }
              : { method, received: target.total, reference: ref.trim() || undefined };
            if (target.code) salon.charge(target.code, payment);
            else salon.chargeDraft(payment);
          }}
        >
          <header className="c-sheet-head">
            <p className="n-eyebrow">{target.name} · total</p>
            <p className="c-sheet-total n-amount">{money(target.total)}</p>
          </header>
          <div className="n-filter c-methods" role="group" aria-label="Medio de pago">
            {methods.map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={method === m}
                onClick={() => setMethod(m)}
              >
                {m}
              </button>
            ))}
          </div>
          {cash ? (
            <>
              <label className="c-label" htmlFor="c-keypad-input">
                Recibido
              </label>
              {/* inputMode none: no system keyboard on phones, typing still works on desktop. */}
              <input
                ref={input}
                id="c-keypad-input"
                className="c-display n-amount"
                inputMode="none"
                autoComplete="off"
                autoFocus
                placeholder="$ 0"
                value={raw ? money(Number(raw)) : ""}
                onChange={(event) => setRaw(digits(event.target.value))}
              />
              <div className="h-quick c-tenders" role="group" aria-label="Efectivo recibido">
                {[target.total, ...tenders(target.total)].map((v) => (
                  <button
                    key={v}
                    type="button"
                    className="n-button"
                    aria-pressed={raw === String(v)}
                    onClick={() => setRaw(String(v))}
                  >
                    {v === target.total ? "Exacto" : money(v)}
                  </button>
                ))}
              </div>
              <div className="c-keypad" role="group" aria-label="Teclado">
                {keys.map((key) => (
                  <button key={key} type="button" onClick={() => press(key)}>
                    {key}
                  </button>
                ))}
                <button
                  type="button"
                  aria-label="Borrar"
                  onClick={() => setRaw((r) => r.slice(0, -1))}
                >
                  <Delete size={20} strokeWidth={1.6} aria-hidden="true" />
                </button>
              </div>
            </>
          ) : (
            <div className="c-other">
              <p className="c-other-amount n-amount">{money(target.total)}</p>
              <p className="n-help">{reference[method][1]} No entra a la caja.</p>
              <label className="c-label" htmlFor="c-reference">
                {reference[method][0]} <span className="c-optional">(opcional)</span>
              </label>
              <input
                id="c-reference"
                className="c-reference"
                autoComplete="off"
                value={ref}
                onChange={(event) => setRef(event.target.value.slice(0, 40))}
              />
            </div>
          )}
          <div className="c-sheet-actions">
            <button type="button" className="n-button" onClick={() => modal.ref.current?.close()}>
              Volver
            </button>
            <button className="n-primary" disabled={!ok}>
              {!cash
                ? `Confirmé el pago por ${method}`
                : !raw
                  ? "Indica lo recibido"
                  : diff < 0
                    ? `Faltan ${money(-diff)}`
                    : diff === 0
                      ? "Cobrar exacto"
                      : `Cobrar · cambio ${money(diff)}`}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}

export function Receipt({ salon }: { salon: Pick<Salon, "receipt" | "clearReceipt"> }) {
  const r = salon.receipt!;
  const modal = useModal(salon.clearReceipt);
  const change = r.received - r.total;
  const cash = r.method === "Efectivo";
  return (
    <>
      <Holding eyebrow={`Cobrado · ${r.code}`} target={r} />
      {/* c-still: replaces the charge sheet in place, so no second entrance. */}
      <dialog {...modal} className="c-sheet c-still" aria-label="Cobro guardado">
        <div className="c-sheet-done" role="status">
          <p className="n-eyebrow">
            {r.name} · cobro guardado · {r.code}
          </p>
          {cash && change > 0 ? (
            <>
              <p className="c-done-label">Entrega de cambio</p>
              <p className="c-sheet-total c-done-amount n-amount">{money(change)}</p>
            </>
          ) : (
            <p className="c-sheet-total c-done-amount">
              {cash ? "Sin cambio" : `Pagado por ${r.method}`}
            </p>
          )}
          <dl className="c-cash">
            <dt>Medio</dt>
            <dd>{r.method}</dd>
            {cash ? (
              <>
                <dt>Recibido</dt>
                <dd className="n-amount">{money(r.received)}</dd>
                <dt>Cambio</dt>
                <dd className="n-amount">{money(change)}</dd>
              </>
            ) : (
              <>
                <dt>Total</dt>
                <dd className="n-amount">{money(r.total)}</dd>
                <dt>Referencia</dt>
                <dd>{r.reference ?? "Sin referencia"}</dd>
              </>
            )}
          </dl>
          <button className="n-primary c-wide" autoFocus onClick={() => modal.ref.current?.close()}>
            Listo
          </button>
        </div>
      </dialog>
    </>
  );
}
