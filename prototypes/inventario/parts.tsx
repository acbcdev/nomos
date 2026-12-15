import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { X } from "lucide-react";
import { money } from "../marco/demo";
import {
  adjustKinds,
  qtyText,
  signed,
  unitLabel,
  type AdjustKind,
  type Item,
  type Move,
  type Role,
  type Stock,
} from "./data";

// Permissions as production names them: «Operar Inventario» (inventory.write) records entries;
// «Registrar mermas y devoluciones físicas» (inventory.adjust) records adjustments.
export type Perms = { write: boolean; adjust: boolean };
export const permsOf = (role: Role): Perms => ({ write: role !== "read", adjust: role === "all" });
export const needWrite = "Para registrar entradas necesitas el permiso «Operar Inventario».";
export const needAdjust =
  "Para ajustar existencias necesitas el permiso «Registrar mermas y devoluciones físicas».";

export type VariantProps = { stock: Stock; perms: Perms; online: boolean };

export function State({ item }: { item: Item }) {
  const out = item.qty === 0;
  return (
    <span className="n-state" data-tone={out ? "warn" : "ok"}>
      {out ? "Por reponer" : "Con existencias"}
    </span>
  );
}

// «Camila Gómez · Hoy 10:02» + quantity + state. `item` is passed when the list mixes articles.
export function MoveRow({
  move,
  item,
  online,
  onSync,
}: {
  move: Move;
  item: Item;
  online: boolean;
  onSync?: () => void;
}) {
  return (
    <li className="i-move" data-pending={move.pending || undefined}>
      <span className="i-move-what">
        <b>{move.kind}</b> · {item.name}
        <small>
          {move.reason ?? move.who}
          {move.amount ? ` · ${money(move.amount)}` : ""} · {move.at}
        </small>
      </span>
      <span className="n-amount i-move-qty">{signed(move.qty, item.unit)}</span>
      {move.pending ? (
        <span className="i-move-state">
          <span className="n-state" data-tone="warn">
            Por sincronizar
          </span>
          {onSync && (
            <button className="n-button" type="button" disabled={!online} onClick={onSync}>
              Sincronizar
            </button>
          )}
        </span>
      ) : (
        <span className="n-state i-move-state">Confirmado</span>
      )}
    </li>
  );
}

function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <label className="i-field">
      <span className="i-label">{label}</span>
      {children}
      {error && (
        <span className="n-help" data-error>
          {error}
        </span>
      )}
    </label>
  );
}

const num = (text: string) => Number(text.replace(",", "."));

// Entrada: one form for the dialog, the inline row and the task page. `fixed` hides the article picker.
export function EntryForm({
  stock,
  online,
  fixed,
  start,
  onDone,
  autoFocus,
}: {
  stock: Stock;
  online: boolean;
  fixed?: Item;
  start?: string;
  onDone?: () => void;
  autoFocus?: boolean;
}) {
  const [id, setId] = useState(fixed?.id ?? start ?? stock.out[0]?.id ?? stock.items[0].id);
  const [qty, setQty] = useState("");
  const [amount, setAmount] = useState("");
  const [tried, setTried] = useState(false);
  const item = fixed ?? stock.items.find((i) => i.id === id)!;
  const invalid = !(num(qty) > 0);
  function submit(event: FormEvent) {
    event.preventDefault();
    setTried(true);
    if (invalid) return;
    stock.record(item.id, num(qty), num(amount) > 0 ? num(amount) : undefined);
    setQty("");
    setAmount("");
    setTried(false);
    onDone?.();
  }
  return (
    <form className="i-form" onSubmit={submit} noValidate>
      {!fixed && (
        <Field label="Artículo">
          <select className="i-in" value={id} onChange={(e) => setId(e.target.value)}>
            {stock.items.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name} · {qtyText(i.qty, i.unit)}
              </option>
            ))}
          </select>
        </Field>
      )}
      <div className="i-grid2">
        <Field
          label={`Cantidad (${unitLabel(item.unit)})`}
          error={tried && invalid ? "Escribe una cantidad mayor que cero." : undefined}
        >
          <input
            className="i-in"
            inputMode="decimal"
            autoComplete="off"
            autoFocus={autoFocus}
            value={qty}
            aria-invalid={tried && invalid}
            onChange={(e) => setQty(e.target.value)}
          />
        </Field>
        <Field label="Valor (opcional)">
          <input
            className="i-in"
            inputMode="numeric"
            autoComplete="off"
            placeholder="$"
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))}
          />
        </Field>
      </div>
      <p className="n-help">
        {online
          ? "Con valor pagado queda como compra; sin él, como entrada manual."
          : "Sin conexión: queda «Por sincronizar» en este celular y el saldo no cambia hasta enviarla."}
      </p>
      <button className="n-primary" type="submit">
        {online ? "Registrar entrada" : "Guardar en este celular"}
      </button>
    </form>
  );
}

// Ajuste: needs connection and the adjust permission. Devolución only applies to finished products.
export function AdjustForm({
  stock,
  online,
  fixed,
  onDone,
}: {
  stock: Stock;
  online: boolean;
  fixed?: Item;
  onDone?: () => void;
}) {
  const [kind, setKind] = useState<AdjustKind>("Merma");
  const [id, setId] = useState(fixed?.id ?? stock.items[0].id);
  const [qty, setQty] = useState("");
  const [reason, setReason] = useState("");
  const [tried, setTried] = useState(false);
  const kinds = adjustKinds.filter(([k]) => k !== "Devolución" || !fixed || fixed.finished);
  const choices = stock.items.filter((i) => kind !== "Devolución" || i.finished);
  const item = fixed ?? choices.find((i) => i.id === id) ?? choices[0];
  const n = num(qty);
  const error = !(n > 0)
    ? "Escribe una cantidad mayor que cero."
    : kind === "Merma" && n > item.qty
      ? `No puedes mermar más de lo que hay (${qtyText(item.qty, item.unit)}).`
      : !reason.trim()
        ? "Escribe el motivo."
        : "";
  function submit(event: FormEvent) {
    event.preventDefault();
    setTried(true);
    if (error || !online) return;
    stock.adjust(item.id, kind, n, reason.trim());
    setQty("");
    setReason("");
    setTried(false);
    onDone?.();
  }
  return (
    <form className="i-form" onSubmit={submit} noValidate>
      <Field label="Tipo de ajuste">
        <select
          className="i-in"
          value={kind}
          onChange={(e) => setKind(e.target.value as AdjustKind)}
        >
          {kinds.map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
      </Field>
      {!fixed && (
        <Field label="Artículo">
          <select className="i-in" value={item.id} onChange={(e) => setId(e.target.value)}>
            {choices.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name} · {qtyText(i.qty, i.unit)}
              </option>
            ))}
          </select>
        </Field>
      )}
      <Field label={`Cantidad (${unitLabel(item.unit)})`}>
        <input
          className="i-in"
          inputMode="decimal"
          autoComplete="off"
          value={qty}
          onChange={(e) => setQty(e.target.value)}
        />
      </Field>
      <Field label="Motivo" error={tried && error && n > 0 ? error : undefined}>
        <input
          className="i-in"
          autoComplete="off"
          value={reason}
          aria-invalid={tried && !reason.trim()}
          onChange={(e) => setReason(e.target.value)}
        />
      </Field>
      {tried && !(n > 0) && (
        <p className="n-help" data-error>
          {error}
        </p>
      )}
      <p className="n-help">
        {online
          ? "Un ajuste corrige el saldo; no registra una venta ni un reembolso."
          : "Los ajustes necesitan conexión. Vuelve a intentarlo cuando haya red."}
      </p>
      <button className="n-primary" type="submit" disabled={!online}>
        Registrar ajuste
      </button>
    </form>
  );
}

export type Request = { mode: "entry" | "adjust"; item?: Item } | null;

// Entrada / Ajuste as a dialog, for the variants that keep the page itself for reading stock.
export function MoveDialog({
  request,
  onClose,
  stock,
  online,
}: {
  request: Request;
  onClose: () => void;
  stock: Stock;
  online: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (request && !dialog.open) dialog.showModal();
    if (!request && dialog.open) dialog.close();
  }, [request]);
  const entry = request?.mode === "entry";
  const fixed = request?.item ? stock.items.find((i) => i.id === request.item!.id) : undefined;
  return (
    <dialog
      ref={ref}
      className="n-dialog"
      aria-labelledby="i-dialog-title"
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      {request && (
        <>
          <div className="n-dialog-head">
            <div>
              <h2 id="i-dialog-title">{entry ? "Registrar entrada" : "Ajustar existencias"}</h2>
              {fixed && (
                <p className="n-help">
                  {fixed.name} · saldo {qtyText(fixed.qty, fixed.unit)}
                </p>
              )}
            </div>
            <button className="n-icon" type="button" aria-label="Cerrar" onClick={onClose}>
              <X size={18} aria-hidden="true" />
            </button>
          </div>
          {entry ? (
            <EntryForm stock={stock} online={online} fixed={fixed} onDone={onClose} autoFocus />
          ) : (
            <AdjustForm stock={stock} online={online} fixed={fixed} onDone={onClose} />
          )}
        </>
      )}
    </dialog>
  );
}

export function Toast({ stock }: { stock: Stock }) {
  const { notice, clearNotice } = stock;
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(clearNotice, 3600);
    return () => clearTimeout(timer);
  }, [notice, clearNotice]);
  return (
    <p className="h-toast" role="status">
      {notice}
    </p>
  );
}

// Administración is out of scope for this round: the same read-only summary sits behind every variant.
const admin = [
  [
    "Catálogo",
    "12 artículos controlados · 3 por reponer",
    "Alta, unidades y estado de cada artículo.",
  ],
  ["Recetas", "3 productos con receta", "Qué ingredientes se descuentan al vender."],
  [
    "Cupos por dispositivo",
    "2 celulares con cupo",
    "Cuánto puede vender cada celular sin conexión.",
  ],
  ["Vínculos con gastos", "2 compras vinculadas", "Compras de Inventario que ya tienen un gasto."],
] as const;
export function Admin({ onBack }: { onBack: () => void }) {
  return (
    <>
      <button type="button" className="i-back" onClick={onBack}>
        ← Existencias
      </button>
      <section className="n-section" aria-labelledby="i-admin">
        <header className="n-section-head">
          <h2 id="i-admin">Administración</h2>
        </header>
        <ul className="i-admin">
          {admin.map(([name, line, help]) => (
            <li key={name}>
              <b>{name}</b>
              <span>{line}</span>
              <small>{help}</small>
            </li>
          ))}
        </ul>
        <p className="n-help">Cada sección se diseñará aparte; aquí solo se ve dónde viven.</p>
      </section>
    </>
  );
}

export function Head({
  perms,
  admin: open,
  children,
}: {
  perms: Perms;
  admin: () => void;
  children?: ReactNode;
}) {
  return (
    <header className="n-head i-head">
      <div>
        <p className="n-eyebrow">Gestión</p>
        <h1>Inventario</h1>
        <p className="n-lede">Lo que hay hoy en el negocio y lo que entró o salió.</p>
      </div>
      <div className="i-head-actions">
        {children}
        <button type="button" className="i-quiet" onClick={open}>
          Administración
        </button>
      </div>
      {!perms.write && (
        <p className="n-help i-head-note">{needWrite} Puedes consultar existencias.</p>
      )}
    </header>
  );
}

// Ficha (the chosen article) and Resumen (nothing chosen): the right column of Plano.
export function Ficha({
  item,
  perms,
  online,
  stock,
  onRequest,
}: VariantProps & { item: Item; onRequest: (mode: "entry" | "adjust") => void }) {
  return (
    <div className="i-ficha">
      <p className="n-eyebrow">{item.finished ? "Producto terminado" : "Ingrediente"}</p>
      <h2 className="i-ficha-name">{item.name}</h2>
      <p className="i-big n-amount">{qtyText(item.qty, item.unit)}</p>
      <State item={item} />
      <p className="n-help">
        {online ? "Saldo confirmado." : "Último saldo confirmado."}
        {item.moves.some((m) => m.pending) && " Las entradas pendientes no lo cambian."}
      </p>
      <div className="i-acts i-acts-ficha">
        {perms.write && (
          <button type="button" className="n-primary" onClick={() => onRequest("entry")}>
            Registrar entrada
          </button>
        )}
        {perms.adjust && (
          <button type="button" className="n-button" onClick={() => onRequest("adjust")}>
            Ajustar
          </button>
        )}
      </div>
      {!perms.write && <p className="n-help">{needWrite}</p>}
      {perms.write && !perms.adjust && <p className="n-help">{needAdjust}</p>}
      <h3 className="i-sub">Movimientos</h3>
      {item.moves.length === 0 ? (
        <p className="i-empty">Sin movimientos todavía.</p>
      ) : (
        <ul className="i-moves">
          {item.moves.map((move) => (
            <MoveRow
              key={move.id}
              move={move}
              item={item}
              online={online}
              onSync={() => stock.sync(item.id, move.id)}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
