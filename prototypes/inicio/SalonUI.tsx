import { useEffect, useRef, useState } from "react";
import { ChevronDown, Plus, X } from "lucide-react";
import { money } from "../marco/demo";
import { Link, type Frame } from "../marco/ui";
import {
  draftLines,
  encargos,
  methods,
  products,
  soldTotal,
  totalOf,
  type Salon,
  type Ticket,
} from "./salon";

import { Charge, Receipt } from "./Cobro";
import { tables } from "./seating";

export function summary(salon: Salon) {
  const atTables = salon.tickets.filter(({ table }) => table).length;
  const direct = salon.sold.length;
  const bill = salon.tickets.filter(({ status }) => status === "Por cobrar");
  return { atTables, direct, bill, billTotal: bill.reduce((sum, t) => sum + totalOf(t), 0) };
}

export function TurnLine({ salon }: { salon: Salon }) {
  const { atTables, direct, bill, billTotal } = summary(salon);
  return (
    <p className="e-summary">
      Caja abierta desde las 8:02.{" "}
      <b>
        {atTables} de {tables.length} mesas
      </b>{" "}
      ocupadas,{" "}
      <b>
        {direct} {direct === 1 ? "ticket directo" : "tickets directos"}
      </b>{" "}
      cobrados y <b className="n-amount">{money(billTotal)}</b> por cobrar en {bill.length}{" "}
      {bill.length === 1 ? "cuenta" : "cuentas"}.
    </p>
  );
}

// Charges of the shift by method. Only Efectivo is expected in the drawer.
export function ByMethod({ salon }: { salon: Salon }) {
  const totals = methods
    .map(
      (m) =>
        [
          m,
          salon.paid.filter(({ method }) => method === m).reduce((s, p) => s + p.total, 0),
        ] as const,
    )
    .filter(([, total]) => total);
  return (
    <p className="h-methods">
      Cobrado:{" "}
      {totals.map(([m, total], i) => (
        <span key={m}>
          {i > 0 && " · "}
          {m} <span className="n-amount">{money(total)}</span>
        </span>
      ))}
      . En caja solo cuenta el efectivo.
    </p>
  );
}

export function Toast({ salon }: { salon: Salon }) {
  return (
    <p className="h-toast" role="status">
      {salon.message}
    </p>
  );
}

export function NewDirect({ salon }: { salon: Salon }) {
  return (
    <button className="n-primary h-new" onClick={salon.newDirect}>
      <Plus size={16} strokeWidth={1.8} aria-hidden="true" /> Venta directa
    </button>
  );
}

export function TicketDetail({
  salon,
  ticket,
  onClose,
}: {
  salon: Salon;
  ticket: Ticket;
  onClose?: () => void;
}) {
  const total = totalOf(ticket);
  const [paying, setPaying] = useState<string | null>(null);
  if (paying === ticket.code)
    return (
      <Charge
        key={ticket.code}
        salon={salon}
        target={{ name: ticket.name, code: ticket.code, lines: ticket.items, total }}
        onBack={() => setPaying(null)}
      />
    );
  return (
    <div className="h-detail">
      <header className="n-dialog-head">
        <div>
          <p className="n-eyebrow">
            {ticket.table ? "En mesa" : "Venta directa"} · {ticket.code} · {ticket.time}
          </p>
          <h2>{ticket.name}</h2>
        </div>
        {onClose && (
          <button className="n-icon" aria-label="Cerrar cuenta" onClick={onClose}>
            <X size={18} strokeWidth={1.6} aria-hidden="true" />
          </button>
        )}
      </header>
      {ticket.items.length ? (
        <ul className="n-lines">
          {ticket.items.map(([name, price], i) => (
            <li key={`${name}-${i}`}>
              {name}
              <span className="n-amount">{money(price)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="h-empty">Cuenta abierta sin productos. Agrega el primero.</p>
      )}
      <div className="h-quick" role="group" aria-label="Agregar producto">
        {products.map((product) => (
          <button
            key={product[0]}
            className="n-button"
            onClick={() => salon.add(ticket.code, product)}
          >
            + {product[0]}
          </button>
        ))}
      </div>
      <p className="n-total">
        Total <span className="n-amount">{money(total)}</span>
      </p>
      <div className="h-detail-actions">
        {ticket.status !== "Por cobrar" && total > 0 && (
          <button className="n-button" onClick={() => salon.requestBill(ticket.code)}>
            Pedir la cuenta
          </button>
        )}
        <button className="n-primary" disabled={!total} onClick={() => setPaying(ticket.code)}>
          Cobrar {money(total)}
        </button>
      </div>
    </div>
  );
}

// Direct sale: add products, charge, done. Nothing stays open.
export function DirectComposer({ salon }: { salon: Salon }) {
  const lines = draftLines(salon.draft ?? []);
  const total = lines.reduce((sum, [, price]) => sum + price, 0);
  const [paying, setPaying] = useState(false);
  if (paying)
    return (
      <Charge
        salon={salon}
        target={{ name: "Venta directa", lines, total }}
        onBack={() => setPaying(false)}
      />
    );
  return (
    <div className="h-detail">
      <header className="n-dialog-head">
        <div>
          <p className="n-eyebrow">Venta directa · se cobra al momento</p>
          <h2>Nuevo ticket</h2>
        </div>
        <button className="n-icon" aria-label="Descartar ticket" onClick={salon.cancelDraft}>
          <X size={18} strokeWidth={1.6} aria-hidden="true" />
        </button>
      </header>
      {lines.length ? (
        <ul className="n-lines">
          {lines.map(([name, price]) => (
            <li key={name}>
              {name}
              <span className="n-amount">{money(price)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="h-empty">Toca los productos para armar el ticket.</p>
      )}
      <div className="h-quick" role="group" aria-label="Agregar producto">
        {products.map(([name]) => (
          <button key={name} className="n-button" onClick={() => salon.addDraft(name)}>
            + {name}
          </button>
        ))}
      </div>
      <p className="n-total">
        Total <span className="n-amount">{money(total)}</span>
      </p>
      <div className="h-detail-actions">
        <button className="n-primary" disabled={!total} onClick={() => setPaying(true)}>
          Cobrar {money(total)}
        </button>
      </div>
    </div>
  );
}

// Charged direct tickets of the shift: read-only, newest first.
export function SoldList({ salon, limit }: { salon: Salon; limit?: number }) {
  const total = salon.sold.reduce((sum, t) => sum + soldTotal(t), 0);
  return (
    <section className="n-section" aria-labelledby="sold-title">
      <header className="n-section-head">
        <h2 id="sold-title">Ventas directas</h2>
        <p className="n-count">
          {salon.sold.length} tickets · <span className="n-amount">{money(total)}</span>
        </p>
      </header>
      {salon.sold.length ? (
        <ul className="h-sold">
          {salon.sold.slice(0, limit).map((t) => (
            <li key={t.code}>
              <span className="h-when">{t.time}</span>
              <span>
                {t.items.map(([name]) => name).join(", ")}
                <small>
                  {t.code} · {t.method}
                </small>
              </span>
              <span className="n-amount">{money(soldTotal(t))}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="h-empty">Aún no hay ventas directas en este turno.</p>
      )}
    </section>
  );
}

// Modal detail, opened whenever the shared selection changes.
export function TicketDialog({ salon }: { salon: Salon }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const ticket = salon.selected;
  const receipt = !ticket && !salon.draft && !!salon.receipt;
  const open = !!ticket || !!salon.draft || receipt;
  useEffect(() => {
    if (open && !dialog.current?.open) dialog.current?.showModal();
    if (!open && dialog.current?.open) dialog.current.close();
  }, [open]);
  return (
    <dialog
      ref={dialog}
      className="n-dialog"
      aria-label={ticket?.name ?? "Cuenta"}
      onClose={(event) => {
        // React bubbles `close` from nested dialogs (a charge sheet); only react to our own.
        if (event.target !== event.currentTarget) return;
        salon.select(null);
        salon.cancelDraft();
        salon.clearReceipt();
      }}
      onClick={(event) => event.target === event.currentTarget && dialog.current?.close()}
    >
      {ticket && (
        <TicketDetail salon={salon} ticket={ticket} onClose={() => dialog.current?.close()} />
      )}
      {salon.draft && <DirectComposer salon={salon} />}
      {receipt && <Receipt salon={salon} />}
    </dialog>
  );
}

export function EncargoList({ limit }: { limit?: number }) {
  return (
    <ul className="h-encargos">
      {encargos.slice(0, limit).map((e) => (
        <li key={e.code}>
          <p className="h-when">{e.when}</p>
          <p>
            {e.what}
            <small>
              {e.who} · {e.code}
            </small>
          </p>
          <p className="h-pay">
            <span className="n-amount">{money(e.total)}</span>
            <small>{e.paid ? `Anticipo ${money(e.paid)}` : "Sin anticipo"}</small>
          </p>
        </li>
      ))}
    </ul>
  );
}

export function Encargos({ frame, limit }: { frame: Frame; limit?: number }) {
  return (
    <section className="n-section" aria-labelledby="encargos-title">
      <header className="n-section-head">
        <h2 id="encargos-title">{limit ? "Próximos encargos" : "Por entregar"}</h2>
        <p className="n-count">{encargos.length} programados</p>
        {limit && (
          <Link frame={frame} to="pedidos" className="h-more">
            Ver encargos
          </Link>
        )}
      </header>
      <EncargoList limit={limit} />
    </section>
  );
}

export function Alerts({ frame }: { frame: Frame }) {
  return (
    <section className="n-section n-alerts" aria-labelledby="alerts-title">
      <header className="n-section-head">
        <h2 id="alerts-title">Por atender</h2>
        <p className="n-count">{alertCount(frame)}</p>
      </header>
      <AlertList frame={frame} />
    </section>
  );
}

export const alertCount = (frame: Frame) => (frame.offline ? 3 : 2);

export function AlertList({ frame }: { frame: Frame }) {
  return (
    <ul className="n-notes">
      {frame.offline && (
        <li className="n-note" role="status">
          <p className="n-note-title" data-tone="warn">
            Sin conexión
          </p>
          <p>Mostrando los últimos datos de este celular.</p>
        </li>
      )}
      <li>
        <details className="n-note">
          <summary>
            <span className="n-note-title" data-tone="warn">
              Un cobro por revisar
              <small>Mesas · Cuenta #0138</small>
            </span>
            <ChevronDown size={16} strokeWidth={1.6} aria-hidden="true" />
          </summary>
          <p>El importe de un cobro quedó por confirmar. Revísalo antes de cerrar la caja.</p>
        </details>
      </li>
      <li>
        <details className="n-note">
          <summary>
            <span className="n-note-title" data-tone="info">
              Dos pendientes de sincronizar
              <small>Guardadas en este celular</small>
            </span>
            <ChevronDown size={16} strokeWidth={1.6} aria-hidden="true" />
          </summary>
          <p>
            Un gasto y una venta esperan red. Consulta su estado en{" "}
            <Link frame={frame} to="gastos">
              Gastos
            </Link>{" "}
            o{" "}
            <Link frame={frame} to="mesas">
              Mesas
            </Link>
            .
          </p>
        </details>
      </li>
    </ul>
  );
}
