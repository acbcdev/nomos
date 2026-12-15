import { money } from "../marco/demo";
import { linesOf, when, type Encargo } from "./parts";

// What one encargo is: lines, client, delivery, and what is still owed. Used in the panel and inline.
export function Detail({
  e,
  away,
  onDeliver,
  onClose,
  panel,
}: {
  e: Encargo;
  away: string;
  onDeliver: () => void;
  onClose?: () => void;
  panel?: boolean;
}) {
  const owed = e.total - e.paid;
  return (
    <div
      className={panel ? "e-detail e-resumen" : "e-detail"}
      role="region"
      aria-label={`Encargo ${e.code}`}
    >
      <p className="n-eyebrow">
        {e.code} · Por entregar {away}
      </p>
      <h3 className="e-detail-who">{e.who}</h3>
      <p className="e-small">
        {when(e.date, e.time)}
        {e.phone && ` · ${e.phone}`}
      </p>
      <ul className="n-lines e-detail-lines">
        {linesOf(e).map(({ qty, name, amount }) => (
          <li key={name}>
            <span>
              {qty} × {name}
            </span>
            <span className="n-amount">{money(amount)}</span>
          </li>
        ))}
      </ul>
      <dl className="e-money">
        <div>
          <dt>Total</dt>
          <dd className="n-amount">{money(e.total)}</dd>
        </div>
        <div>
          <dt>Anticipo recibido</dt>
          <dd className="n-amount">{e.paid ? `− ${money(e.paid)}` : money(0)}</dd>
        </div>
        <div className="e-owed">
          <dt>Saldo por cobrar</dt>
          <dd className="n-amount">{money(owed)}</dd>
        </div>
      </dl>
      {e.note && <p className="e-note">{e.note}</p>}
      <div className="e-detail-actions">
        {onClose && (
          <button type="button" className="n-button" onClick={onClose}>
            Cerrar
          </button>
        )}
        <button type="button" className="n-primary" onClick={onDeliver}>
          {owed ? `Entregar y cobrar ${money(owed)}` : "Entregar"}
        </button>
      </div>
      <p className="n-help">
        {owed ? "Al entregar se cobra el saldo." : "Ya está pagado: solo falta entregarlo."}
      </p>
    </div>
  );
}
