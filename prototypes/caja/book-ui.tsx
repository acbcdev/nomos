import { useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { ArrowDownLeft, ArrowUpRight, Banknote, ChevronDown, CloudUpload } from "lucide-react";
import {
  CloseForm,
  Devices,
  MoveForm,
  OpenForm,
  Receipt,
  SectionTitle,
  StateBadge,
  SyncPanel,
} from "./cash-ui";
import { money, type CashDemo, type Direction, type Movement } from "./demo";

export function BookStatus({ demo, children }: { demo: CashDemo; children?: ReactNode }) {
  if (!demo.register) return null;
  return (
    <section className="book-status" aria-label="Resumen de caja">
      <div className="book-status-name">
        <span className="book-status-icon">
          <Banknote size={20} aria-hidden="true" />
        </span>
        <div>
          <StateBadge demo={demo} />
          <p>Apertura a las {demo.register.openedAt}</p>
        </div>
      </div>
      {children}
      <div className="book-total">
        <span>Efectivo esperado · COP</span>
        <strong>{money(demo.expected)}</strong>
        <small data-partial={demo.partial}>{demo.estimateLabel}</small>
      </div>
    </section>
  );
}

export function BookClosed({ demo }: { demo: CashDemo }) {
  return (
    <div className="book-closed">
      <section className="cash-card">
        <StateBadge demo={demo} />
        <SectionTitle
          title="Abrir caja del turno"
          detail="Registra el fondo inicial y los celulares que participarán."
        />
        <OpenForm demo={demo} onDone={() => {}} />
      </section>
      <section className="cash-card">
        <SectionTitle title={demo.receipt ? "Último cierre" : "Libro de caja"} />
        {demo.receipt ? (
          <Receipt demo={demo} />
        ) : (
          <p className="cash-empty">Los movimientos aparecerán cuando abras caja.</p>
        )}
      </section>
    </div>
  );
}

export function BookTools({ demo }: { demo: CashDemo }) {
  return (
    <section className="cash-card book-tools" aria-label="Sincronización y cierre">
      <SyncPanel demo={demo} />
      <details className="book-close">
        <summary>
          <span>
            <strong>Celulares y cierre</strong>
            <small>
              {demo.activeCount
                ? `${demo.activeCount} ${demo.activeCount === 1 ? "celular sigue en curso" : "celulares siguen en curso"}`
                : demo.hasLost
                  ? "Cierre con revisión"
                  : "Ningún celular en curso"}
            </small>
          </span>
          <ChevronDown size={18} aria-hidden="true" />
        </summary>
        <div className="book-close-body">
          <Devices demo={demo} />
          <CloseForm demo={demo} onDone={() => {}} />
        </div>
      </details>
    </section>
  );
}

export function BookEditor({
  demo,
  direction,
  onDone,
  onCancel,
}: {
  demo: CashDemo;
  direction?: Direction;
  onDone: () => void;
  onCancel: () => void;
}) {
  const title = useRef<HTMLHeadingElement>(null);
  const id = useId();
  const origin = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (document.activeElement instanceof HTMLElement) origin.current = document.activeElement;
    title.current?.focus();
  }, []);
  function finish(action: () => void) {
    action();
    if (origin.current?.isConnected) origin.current.focus({ preventScroll: true });
  }
  return (
    <section className="book-editor" aria-labelledby={id}>
      <h3 tabIndex={-1} id={id} ref={title}>
        {direction === "in"
          ? "Registrar entrada"
          : direction === "out"
            ? "Registrar retiro"
            : "Nuevo movimiento"}
      </h3>
      <MoveForm
        demo={demo}
        initialDirection={direction}
        onDone={() => finish(onDone)}
        onCancel={() => finish(onCancel)}
      />
    </section>
  );
}

export function MovementAmount({ movement }: { movement: Movement }) {
  const income = movement.direction === "in";
  return (
    <strong className="cash-movement-amount book-amount" data-in={income}>
      <span className="sr-only">{income ? "Entrada:" : "Retiro:"} </span>
      {income ? "+" : "−"}
      {money(movement.amount)}
    </strong>
  );
}

export function MovementIcon({ direction }: { direction: Direction }) {
  const Icon = direction === "in" ? ArrowDownLeft : ArrowUpRight;
  return (
    <span className="cash-movement-icon" data-in={direction === "in"}>
      <Icon size={17} aria-hidden="true" />
    </span>
  );
}

export function LocalTag() {
  return (
    <span className="cash-pending-label">
      <CloudUpload size={13} aria-hidden="true" /> Guardado en este celular
    </span>
  );
}
