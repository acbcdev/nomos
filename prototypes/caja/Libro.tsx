import { useState } from "react";
import { BookOpenText, ChevronDown, ChevronRight } from "lucide-react";
import {
  Breakdown,
  CloseForm,
  Devices,
  MoveForm,
  MovementList,
  OpenForm,
  Receipt,
  RecordButton,
  SectionTitle,
  StateBadge,
  SyncPanel,
} from "./cash-ui";
import { money, type CashDemo } from "./demo";

export function Libro({ demo }: { demo: CashDemo }) {
  const [recording, setRecording] = useState(false);
  return (
    <div className="cash-variant cash-ledger">
      <section className="cash-ledger-head" aria-label="Resumen de caja">
        <span className="cash-ledger-icon">
          <BookOpenText size={22} aria-hidden="true" />
        </span>
        <div>
          <StateBadge demo={demo} />
          <p>
            {demo.register
              ? `Apertura a las ${demo.register.openedAt}`
              : demo.receipt
                ? "Último turno registrado"
                : "No hay turno activo"}
          </p>
        </div>
        {demo.register && (
          <div className="cash-ledger-total">
            <span>Efectivo esperado · COP</span>
            <strong>{money(demo.expected)}</strong>
            <small>{demo.estimateLabel}</small>
          </div>
        )}
      </section>
      {demo.register ? (
        <>
          <div className="cash-ledger-grid">
            <section className="cash-card cash-ledger-book">
              <div className="cash-ledger-book-head">
                <SectionTitle
                  title="Movimientos del turno"
                  detail="Entradas y retiros, del más reciente al más antiguo."
                />
                {!recording && (
                  <RecordButton
                    demo={demo}
                    action={() => setRecording(true)}
                    label="Nuevo movimiento"
                  />
                )}
              </div>
              {recording && (
                <div className="cash-ledger-entry">
                  <h3>Nuevo movimiento</h3>
                  <MoveForm
                    demo={demo}
                    onDone={() => setRecording(false)}
                    onCancel={() => setRecording(false)}
                  />
                </div>
              )}
              <MovementList demo={demo} filterable />
            </section>
            <div className="cash-ledger-side">
              <section className="cash-card">
                <SectionTitle title="Desglose" detail="Solo operaciones sincronizadas." />
                <Breakdown demo={demo} />
              </section>
              <details className="cash-card cash-ledger-devices">
                <summary>
                  <span>
                    <strong>Celulares y cierre</strong>
                    <small>
                      {demo.activeCount
                        ? `${demo.activeCount} ${demo.activeCount === 1 ? "celular en curso" : "celulares en curso"}`
                        : "Ningún celular en curso"}
                    </small>
                  </span>
                  <ChevronDown size={18} aria-hidden="true" />
                </summary>
                <Devices demo={demo} />
                <CloseForm demo={demo} onDone={() => setRecording(false)} />
              </details>
            </div>
          </div>
          <div className="cash-card">
            <SyncPanel demo={demo} />
          </div>
        </>
      ) : (
        <div className="cash-ledger-grid">
          <section className="cash-card">
            <SectionTitle
              title="Abrir caja del turno"
              detail="Anota el fondo inicial y confirma qué celulares participarán."
            />
            <OpenForm demo={demo} onDone={() => setRecording(false)} />
          </section>
          <section className="cash-card">
            <SectionTitle title={demo.receipt ? "Último cierre" : "Libro de caja"} />
            {demo.receipt ? (
              <Receipt demo={demo} />
            ) : (
              <p className="cash-empty">
                <ChevronRight size={16} aria-hidden="true" /> Los movimientos aparecerán cuando
                abras caja.
              </p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
