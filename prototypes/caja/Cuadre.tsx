import { useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BookClosed, BookEditor, BookStatus, BookTools, LocalTag, MovementAmount } from "./book-ui";
import { money, type CashDemo, type Direction } from "./demo";

function Column({
  direction,
  demo,
  editing,
  onEdit,
  onCancel,
}: {
  direction: Direction;
  demo: CashDemo;
  editing: boolean;
  onEdit: () => void;
  onCancel: () => void;
}) {
  const incoming = direction === "in";
  const Icon = incoming ? ArrowDownLeft : ArrowUpRight;
  const label = incoming ? "Entradas" : "Retiros";
  const rows = demo.movements.filter((row) => row.direction === direction);
  const sum = rows.reduce((total, row) => total + (row.pending ? 0n : row.amount), 0n);
  const pending = rows.filter((row) => row.pending).length;
  return (
    <section className="cash-card book-column" data-in={incoming} aria-label={label}>
      <header className="book-column-head">
        <div>
          <h2>
            <Icon size={18} aria-hidden="true" /> {label}
          </h2>
          <p>Subtotal sincronizado</p>
        </div>
        <strong>
          {incoming ? "+" : "−"}
          {money(sum)}
        </strong>
      </header>
      <Button
        variant={incoming ? "default" : "outline"}
        disabled={!demo.canMove}
        type="button"
        aria-expanded={editing}
        onClick={editing ? onCancel : onEdit}
      >
        <Plus aria-hidden="true" /> {incoming ? "Nueva entrada" : "Nuevo retiro"}
      </Button>
      {editing && (
        <BookEditor demo={demo} direction={direction} onDone={onCancel} onCancel={onCancel} />
      )}
      {pending > 0 && (
        <p className="book-column-local">
          {pending}{" "}
          {pending === 1 ? "movimiento local no incluido" : "movimientos locales no incluidos"} en
          el subtotal.
        </p>
      )}
      {rows.length ? (
        <ul
          className="book-column-items"
          aria-label={`Movimientos: ${label.toLocaleLowerCase("es")}`}
        >
          {rows.map((row) => (
            <li key={row.id}>
              <div>
                <strong>{row.reason}</strong>
                <small>
                  {row.time} · {row.actor} · {row.device}
                </small>
                {row.pending && <LocalTag />}
              </div>
              <MovementAmount movement={row} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="cash-empty">
          {incoming ? "Aún no hay entradas manuales." : "Aún no hay retiros de efectivo."}
        </p>
      )}
    </section>
  );
}

export function Cuadre({ demo }: { demo: CashDemo }) {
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
  const [editor, setEditor] = useState<Direction | null>(null);

  return (
    <div className="cash-variant book-variant book-reconcile">
      <BookStatus demo={demo}>
        <dl className="book-formula">
          <div>
            <dt>Fondo inicial</dt>
            <dd>{money(register.opening)}</dd>
          </div>
          <div>
            <dt>Cobros netos</dt>
            <dd>+{money(register.netSales)}</dd>
          </div>
        </dl>
      </BookStatus>
      <div className="book-columns">
        {(["in", "out"] as const).map((direction) => (
          <Column
            key={direction}
            direction={direction}
            demo={demo}
            editing={editor === direction}
            onEdit={() => setEditor(direction)}
            onCancel={() => setEditor(null)}
          />
        ))}
      </div>
      <p className="book-equation">
        El efectivo esperado suma el fondo, los cobros netos y las entradas, y resta los retiros
        sincronizados.
      </p>
      <BookTools demo={demo} />
    </div>
  );
}
