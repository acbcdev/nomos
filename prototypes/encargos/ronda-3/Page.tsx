import { useEffect, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { money } from "../marco/demo";
import type { Frame } from "../marco/ui";
import { Builder } from "./Builder";
import { dayLong, seed, stamp, TODAY, when, type Encargo } from "./parts";

// «panel»: the page keeps one frame (list left, panel right) and creating swaps the contents in place.
// «hoja»: the list never moves; creating opens a sheet over it.
export type Mode = "panel" | "hoja";

const daysFrom = (iso: string) => Math.round((Date.parse(iso) - Date.parse(TODAY)) / 864e5);
const away = (iso: string) => {
  const n = daysFrom(iso);
  return n <= 0 ? "hoy" : n === 1 ? "mañana" : `en ${n} días`;
};
// «3 × Torta de zanahoria, 2 × Termo» → summed per product, grouped per delivery day.
function prep(list: Encargo[]) {
  const days = new Map<string, Map<string, number>>();
  for (const e of list)
    for (const part of e.what.split(", ")) {
      const [, qty, name] = part.match(/^(\d+) × (.+)$/) ?? [];
      if (!name) continue;
      const day = days.get(e.date) ?? new Map<string, number>();
      day.set(name, (day.get(name) ?? 0) + Number(qty));
      days.set(e.date, day);
    }
  return [...days].slice(0, 2).map(([date, items]) => ({ date, items: [...items] }));
}

// What the empty right column is worth: next delivery, money still to collect, what to prepare.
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

export function EncargosPage({ frame, mode }: { frame: Frame; mode: Mode }) {
  const [list, setList] = useState(seed);
  const [creating, setCreating] = useState(false);
  const [message, setMessage] = useState("");
  const title = useRef<HTMLHeadingElement>(null);
  const sheet = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (mode === "hoja") {
      if (creating && !sheet.current?.open) sheet.current?.showModal();
      if (!creating && sheet.current?.open) sheet.current.close();
    }
    const target = creating ? document.getElementById("c-prod") : title.current;
    target?.focus({ preventScroll: true });
  }, [creating, mode]);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(""), 3200);
    return () => clearTimeout(timer);
  }, [message]);

  function save(data: Omit<Encargo, "code">) {
    const code = `E-0${18 + list.length}`;
    setList((all) => [...all, { ...data, code }].sort((a, b) => stamp(a).localeCompare(stamp(b))));
    setCreating(false);
    setMessage(
      `${code} guardado${frame.offline ? " en este celular · se enviará al volver la red" : ""} · ${when(data.date, data.time)}`,
    );
  }
  const builder = <Builder onSave={save} onCancel={() => setCreating(false)} />;

  const listSection = (
    <section className="n-section" aria-labelledby="encargos-title">
      <header className="n-section-head">
        <h2 id="encargos-title">Por entregar</h2>
        <p className="n-count">{list.length} programados</p>
        <button className="n-primary h-new" onClick={() => setCreating(true)}>
          <Plus size={16} strokeWidth={1.8} aria-hidden="true" /> Nuevo encargo
        </button>
      </header>
      <ul className="h-encargos">
        {list.map((e) => (
          <li key={e.code}>
            <p className="h-when">{when(e.date, e.time)}</p>
            <p>
              {e.what}
              <small>
                {e.who} · {e.code}
                {e.note && ` · ${e.note}`}
              </small>
            </p>
            <p className="h-pay">
              <span className="n-amount">{money(e.total)}</span>
              <small>{e.paid ? `Anticipo ${money(e.paid)}` : "Sin anticipo"}</small>
            </p>
          </li>
        ))}
      </ul>
    </section>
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
      {mode === "panel" ? (
        <div className="e-split e-frame">
          {creating ? (
            builder
          ) : (
            <>
              {listSection}
              <Resumen list={list} />
            </>
          )}
        </div>
      ) : (
        <>
          {listSection}
          <dialog
            ref={sheet}
            className="n-dialog e-sheet"
            aria-label="Nuevo encargo"
            onClose={() => setCreating(false)}
          >
            {creating && <div className="e-split">{builder}</div>}
          </dialog>
        </>
      )}
      <p className="h-toast" role="status">
        {message}
      </p>
    </div>
  );
}
