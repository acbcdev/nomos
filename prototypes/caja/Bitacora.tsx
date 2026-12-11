import { useState } from "react";
import { ChevronDown, ClipboardList } from "lucide-react";
import {
  BookClosed,
  BookEditor,
  BookStatus,
  BookTools,
  MovementAmount,
  MovementIcon,
} from "./book-ui";
import { Breakdown, RecordButton, SectionTitle } from "./cash-ui";
import { type CashDemo, type Movement } from "./demo";

function RecordDetail({ row }: { row: Movement }) {
  return (
    <dl className="book-record-detail">
      <div>
        <dt>Responsable</dt>
        <dd>{row.actor}</dd>
      </div>
      <div>
        <dt>Celular</dt>
        <dd>{row.device}</dd>
      </div>
      <div>
        <dt>Tipo</dt>
        <dd>{row.direction === "in" ? "Entrada de efectivo" : "Retiro de efectivo"}</dd>
      </div>
      <div>
        <dt>Estado</dt>
        <dd>{row.pending ? "Guardado en este celular" : "Incluido en el total"}</dd>
      </div>
    </dl>
  );
}

export function Bitacora({ demo }: { demo: CashDemo }) {
  return demo.register ? (
    <ActiveBook demo={demo} register={demo.register} />
  ) : (
    <div className="cash-variant book-variant">
      <BookClosed demo={demo} />
    </div>
  );
}

function ActiveBook({
  demo,
  register,
}: {
  demo: CashDemo;
  register: NonNullable<CashDemo["register"]>;
}) {
  const [editing, setEditing] = useState(false);
  const [selection, setSelection] = useState<number | null | undefined>(undefined);

  const selected = demo.movements.find(
    ({ id }) => id === (selection === undefined ? demo.movements[0]?.id : selection),
  );
  return (
    <div className="cash-variant book-variant book-journal">
      <BookStatus demo={demo} />
      <section className="cash-card book-journal-card">
        <header className="book-heading-row">
          <SectionTitle
            title="Bitácora del turno"
            detail="Abre un movimiento para consultar quién lo registró y desde qué celular."
          />
          <RecordButton demo={demo} action={() => setEditing(true)} label="Nuevo movimiento" />
        </header>
        {editing && (
          <BookEditor
            demo={demo}
            onDone={() => {
              setEditing(false);
              setSelection(undefined);
            }}
            onCancel={() => setEditing(false)}
          />
        )}
        <div className="book-journal-layout">
          <ol className="book-timeline" aria-label="Cronología de movimientos">
            {demo.movements.map((row) => {
              const active = row.id === selected?.id;
              return (
                <li key={row.id}>
                  <button
                    className="book-event"
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelection(active ? null : row.id)}
                  >
                    <MovementIcon direction={row.direction} />
                    <span className="book-event-copy">
                      <time>{row.time}</time>
                      <strong>{row.reason}</strong>
                      {row.pending && <small>Pendiente de sincronizar</small>}
                    </span>
                    <MovementAmount movement={row} />
                    <ChevronDown size={15} aria-hidden="true" />
                  </button>
                  {active && (
                    <div className="book-detail-inline">
                      <RecordDetail row={row} />
                    </div>
                  )}
                </li>
              );
            })}
            <li className="book-opening">
              <span aria-hidden="true" />
              <p>
                <time>{register.openedAt}</time>
                <strong>Apertura de caja</strong>
              </p>
            </li>
          </ol>
          <div className="book-inspector" aria-live="polite">
            <span className="book-inspector-label">
              <ClipboardList size={16} aria-hidden="true" /> Detalle del movimiento
            </span>
            {selected ? (
              <>
                <h3>{selected.reason}</h3>
                <RecordDetail row={selected} />
              </>
            ) : (
              <p className="cash-empty">
                {demo.movements.length
                  ? "Selecciona un movimiento."
                  : "Todavía no hay movimientos en este turno."}
              </p>
            )}
          </div>
        </div>
      </section>
      <details className="cash-card book-breakdown">
        <summary>
          Desglose del efectivo <ChevronDown size={18} aria-hidden="true" />
        </summary>
        <Breakdown demo={demo} />
      </details>
      <BookTools demo={demo} />
    </div>
  );
}
