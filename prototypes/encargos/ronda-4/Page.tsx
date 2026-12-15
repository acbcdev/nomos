import { useEffect, useRef, useState } from "react";
import { ChevronDown, Plus } from "lucide-react";
import { money } from "../marco/demo";
import type { Frame } from "../marco/ui";
import { Charge, Receipt } from "../inicio/Cobro";
import type { Method, Payment, Receipt as Paid } from "../inicio/salon";
import { Builder } from "./Builder";
import { Detail } from "./Detail";
import { dayLong, linesOf, NOW, seed, stamp, TODAY, when, type Encargo } from "./parts";

// Same frame in every variant (list left, panel right, Panel chosen in round 3).
// The variants differ in how an encargo gets opened and delivered:
//  «detalle»: pick a row, the detail takes the right column.
//  «fila»:    the row opens in place; the right column keeps the summary.
//  «directo»: no detail; each row has «Entregar» and goes straight to the charge.
export type Mode = "detalle" | "fila" | "directo";
type Done = Encargo & { collected: number; method?: Method };

const daysFrom = (iso: string) => Math.round((Date.parse(iso) - Date.parse(TODAY)) / 864e5);
const away = (iso: string) => {
  const n = daysFrom(iso);
  return n <= 0 ? "hoy" : n === 1 ? "mañana" : `en ${n} días`;
};
// «3 × Torta de zanahoria, 2 × Termo» → summed per product, grouped per delivery day.
function prep(list: Encargo[]) {
  const days = new Map<string, Map<string, number>>();
  for (const e of list)
    for (const { qty, name } of linesOf(e)) {
      const day = days.get(e.date) ?? new Map<string, number>();
      day.set(name, (day.get(name) ?? 0) + qty);
      days.set(e.date, day);
    }
  return [...days].slice(0, 2).map(([date, items]) => ({ date, items: [...items] }));
}

// What the right column is worth while nothing is selected.
function Resumen({ list }: { list: Encargo[] }) {
  if (!list.length)
    return (
      <div className="h-side-empty">
        <p className="n-eyebrow">Sin encargos</p>
        <p>Usa «Nuevo encargo» para armar un pedido que se entrega otro día.</p>
      </div>
    );
  const [next] = list;
  const owed = list.reduce((sum, e) => sum + e.total - e.paid, 0);
  const paid = list.reduce((sum, e) => sum + e.paid, 0);
  return (
    <aside className="e-resumen" aria-label="Resumen de encargos">
      <p className="n-eyebrow">Próxima entrega</p>
      <p className="e-big">{when(next.date, next.time)}</p>
      <p className="e-small">
        {away(next.date)} · {next.who}
      </p>
      <p className="n-eyebrow">Saldo por cobrar</p>
      <p className="e-big n-amount">{money(owed)}</p>
      <p className="e-small">
        En {list.length} encargos · anticipos recibidos {money(paid)}
      </p>
      <p className="n-eyebrow">Por preparar</p>
      {prep(list).map(({ date, items }) => (
        <div key={date}>
          <p className="e-day-h">{dayLong(date)}</p>
          <ul className="n-lines">
            {items.slice(0, 4).map(([name, qty]) => (
              <li key={name}>
                {name}
                <span className="n-amount">{qty}</span>
              </li>
            ))}
            {items.length > 4 && <li className="e-small">y {items.length - 4} más</li>}
          </ul>
        </div>
      ))}
    </aside>
  );
}

const Pay = ({ e }: { e: Encargo }) => (
  <span className="h-pay">
    <span className="n-amount">{money(e.total)}</span>
    <small>{e.total === e.paid ? "Pagado" : `Saldo ${money(e.total - e.paid)}`}</small>
  </span>
);
const Summary = ({ e }: { e: Encargo }) => (
  <span>
    {e.what}
    <small>
      {e.who} · {e.code}
    </small>
  </span>
);

export function EncargosPage({ frame, mode }: { frame: Frame; mode: Mode }) {
  const [list, setList] = useState(seed);
  const [done, setDone] = useState<Done[]>([]);
  const [creating, setCreating] = useState(false);
  const [message, setMessage] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [paying, setPaying] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<Paid | null>(null);
  const title = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const target = creating ? document.getElementById("c-prod") : title.current;
    target?.focus({ preventScroll: true });
  }, [creating]);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(""), 3600);
    return () => clearTimeout(timer);
  }, [message]);

  const offline = frame.offline ? " · guardado en este celular, se enviará al volver la red" : "";
  function save(data: Omit<Encargo, "code">) {
    const code = `E-0${17 + list.length + done.length}`;
    setList((all) => [...all, { ...data, code }].sort((a, b) => stamp(a).localeCompare(stamp(b))));
    setCreating(false);
    setMessage(`${code} guardado${offline} · ${when(data.date, data.time)}`);
  }
  // The saldo is the only thing charged; the anticipo already came in when the encargo was made.
  function deliver(e: Encargo, payment?: Payment) {
    const owed = e.total - e.paid;
    setList((all) => all.filter(({ code }) => code !== e.code));
    setDone((all) => [{ ...e, collected: payment ? owed : 0, method: payment?.method }, ...all]);
    setOpen(null);
    setPaying(null);
    if (payment)
      setReceipt({
        ...payment,
        name: `${e.who} · saldo`,
        code: e.code,
        lines: linesOf(e).map(({ qty, name, amount }) => [`${qty} × ${name}`, amount]),
        total: owed,
      });
    setMessage(`${e.code} entregado${payment ? ` · saldo ${money(owed)} cobrado` : ""}${offline}`);
  }
  const start = (e: Encargo) => (e.total === e.paid ? deliver(e) : setPaying(e.code));
  // ponytail: Charge/Receipt only read these; the real hook is the Salon of inicio.
  const till = {
    charge: (code: string, payment: Payment) => {
      const e = list.find((x) => x.code === code);
      if (e) deliver(e, payment);
    },
    chargeDraft: () => {},
  };
  const slip = { receipt, clearReceipt: () => setReceipt(null) };

  const payingE = list.find(({ code }) => code === paying);
  const picked = list.find(({ code }) => code === open);
  const toggle = (code: string) => setOpen((c) => (c === code ? null : code));

  const side = receipt ? (
    <Receipt salon={slip} />
  ) : payingE ? (
    <Charge
      key={payingE.code}
      salon={till}
      target={{
        name: `${payingE.who} · saldo`,
        code: payingE.code,
        lines: [],
        total: payingE.total - payingE.paid,
      }}
      onBack={() => setPaying(null)}
    />
  ) : mode === "detalle" && picked ? (
    <Detail
      e={picked}
      away={away(picked.date)}
      onDeliver={() => start(picked)}
      onClose={() => setOpen(null)}
      panel
    />
  ) : (
    <Resumen list={list} />
  );

  const rows = (
    <ul className="e-rows">
      {list.map((e) => {
        const isOpen = open === e.code;
        if (mode === "directo")
          return (
            <li key={e.code} className="e-row e-row-direct">
              <span className="h-when">{when(e.date, e.time)}</span>
              <Summary e={e} />
              <Pay e={e} />
              <button
                className="n-button"
                aria-label={`Entregar ${e.code}`}
                onClick={() => start(e)}
              >
                Entregar
              </button>
            </li>
          );
        return (
          <li key={e.code}>
            <button
              className="e-row"
              aria-expanded={mode === "fila" ? isOpen : undefined}
              aria-pressed={mode === "detalle" ? isOpen : undefined}
              onClick={() => toggle(e.code)}
            >
              <span className="h-when">{when(e.date, e.time)}</span>
              <Summary e={e} />
              <Pay e={e} />
              {mode === "fila" && <ChevronDown className="e-chev" size={16} aria-hidden="true" />}
            </button>
            {mode === "fila" && (
              <div className="e-inline" data-open={isOpen}>
                <div inert={!isOpen}>
                  <Detail e={e} away={away(e.date)} onDeliver={() => start(e)} />
                </div>
              </div>
            )}
          </li>
        );
      })}
      {!list.length && <li className="h-empty">No hay encargos por entregar.</li>}
    </ul>
  );

  return (
    <div className="n-page">
      <header className="n-head">
        <p className="n-eyebrow">Servicio</p>
        <h1 ref={title} tabIndex={-1}>
          Encargos
        </h1>
        <p className="n-lede">Pedidos para preparar y entregar otro día.</p>
      </header>
      <div className="e-split e-frame">
        {creating ? (
          <Builder onSave={save} onCancel={() => setCreating(false)} />
        ) : (
          <>
            <div>
              <section className="n-section" aria-labelledby="encargos-title">
                <header className="n-section-head">
                  <h2 id="encargos-title">Por entregar</h2>
                  <p className="n-count">{list.length} programados</p>
                  <button className="n-primary h-new" onClick={() => setCreating(true)}>
                    <Plus size={16} strokeWidth={1.8} aria-hidden="true" /> Nuevo encargo
                  </button>
                </header>
                {rows}
              </section>
              {!!done.length && (
                <section className="n-section e-done" aria-labelledby="done-title">
                  <header className="n-section-head">
                    <h2 id="done-title">Entregados hoy</h2>
                    <p className="n-count">{done.length}</p>
                  </header>
                  <ul>
                    {done.map((e) => (
                      <li key={e.code}>
                        <span>
                          {e.who}
                          <small>
                            {e.code} · entregado {NOW}
                          </small>
                        </span>
                        <span className="e-small">
                          {e.collected
                            ? `Saldo ${money(e.collected)} · ${e.method}`
                            : "Sin saldo por cobrar"}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
            <div className="e-side">{side}</div>
          </>
        )}
      </div>
      <p className="h-toast" role="status">
        {message}
      </p>
    </div>
  );
}
