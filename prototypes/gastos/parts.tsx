import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Delete, X } from "lucide-react";
import { money } from "../marco/demo";
import { FILE_ERROR, receiptOk, when, type Expense, type Gastos, type Role } from "./data";

// Permissions as production names them (business-types.ts): «Operar Gastos» (expenses.write),
// «Cobrar en efectivo» (cash.collect), «Operar Inventario» (inventory.write).
export type Perms = { write: boolean; cash: boolean; cashOpen: boolean; link: boolean };
export const permsOf = (role: Role): Perms => ({
  write: role !== "none",
  cash: role === "all" || role === "closed" || role === "empty",
  cashOpen: role === "all" || role === "empty",
  link: role === "all" || role === "closed" || role === "empty",
});
export const need = {
  write: "Esta persona no tiene permiso para operar Gastos. Necesitas el permiso «Operar Gastos».",
  cash: "Para pagar desde la caja necesitas el permiso «Cobrar en efectivo».",
  link: "Para vincular con Inventario necesitas el permiso «Operar Inventario».",
};
export type VariantProps = { g: Gastos; perms: Perms; online: boolean };

export function Modal({
  open,
  onClose,
  className = "n-dialog",
  label,
  children,
}: {
  open: boolean;
  onClose: () => void;
  className?: string;
  label: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className={className}
      aria-label={label}
      onClose={onClose}
      onClick={(event) => event.target === event.currentTarget && onClose()}
    >
      {open && children}
    </dialog>
  );
}

export function CloseButton({ onClick }: { onClick: () => void }) {
  return (
    <button className="n-icon" type="button" aria-label="Cerrar" onClick={onClick}>
      <X size={18} aria-hidden="true" />
    </button>
  );
}

export function Toast({ g }: { g: Gastos }) {
  const { notice, clearNotice } = g;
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

export function Head({ children }: { children?: ReactNode }) {
  return (
    <header className="n-head i-head">
      <div>
        <p className="n-eyebrow">Gestión</p>
        <h1>Gastos</h1>
        <p className="n-lede">Registra lo que sale del negocio y consulta el historial.</p>
      </div>
      {children && <div className="i-head-actions">{children}</div>}
    </header>
  );
}

export function Blocked() {
  return (
    <div className="n-page">
      <Head />
      <p className="i-empty">{need.write}</p>
    </div>
  );
}

// Connection + drafts in one line: what is waiting on this phone and how to send it.
export function Strip({ g, online }: { g: Gastos; online: boolean }) {
  const { pending } = g;
  if (online && !pending.length) return null;
  return (
    <p className="i-strip">
      {pending.length ? (
        <span className="n-state" data-tone="warn">
          {pending.length} {pending.length === 1 ? "gasto" : "gastos"} por sincronizar
          {!online && " · sin conexión"}
        </span>
      ) : (
        <span className="n-state">Sin conexión. Los gastos nuevos se guardan en este celular.</span>
      )}
      {pending.length > 0 && (
        <button
          type="button"
          className="n-button"
          disabled={!online}
          onClick={() => g.sync(pending.map((x) => x.id))}
        >
          {online ? "Sincronizar ahora" : "Sin conexión"}
        </button>
      )}
    </p>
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

const digits = (value: string) => value.replace(/\D/g, "").replace(/^0+/, "").slice(0, 8);
const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "000", "0"];

// Nuevo gasto: one form for the inline composer, the side panel and the keypad sheet.
export function NewForm({
  g,
  perms,
  online,
  onDone,
  keypad,
}: VariantProps & { onDone?: () => void; keypad?: boolean }) {
  const [raw, setRaw] = useState("");
  const [concept, setConcept] = useState("");
  const [file, setFile] = useState("");
  const [fileError, setFileError] = useState("");
  const [fileKey, setFileKey] = useState(0);
  const [cash, setCash] = useState(false);
  const [tried, setTried] = useState(false);
  const amount = Number(raw);
  const amountError = amount > 0 ? "" : "Escribe un importe válido mayor que cero.";
  const conceptError = concept.trim() ? "" : "Escribe el concepto.";
  const canCash = perms.cash && perms.cashOpen;
  const input = useRef<HTMLInputElement>(null);

  function pick(files: FileList | null, reset: () => void) {
    const next = files?.[0];
    if (next && !receiptOk(next)) {
      setFile("");
      setFileError(FILE_ERROR);
      reset();
      return;
    }
    setFile(next?.name ?? "");
    setFileError("");
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    setTried(true);
    if (amountError || conceptError || fileError) return;
    g.add({ amount, concept: concept.trim(), receipt: file || undefined, cash: canCash && cash });
    setRaw("");
    setConcept("");
    setFile("");
    setFileKey((n) => n + 1);
    setCash(false);
    setTried(false);
    onDone?.();
  }

  return (
    <form className="i-form g-form" onSubmit={submit} noValidate>
      <div className="g-amount-field">
        {keypad ? (
          <>
            <label className="c-label" htmlFor="g-amount">
              Importe
            </label>
            {/* inputMode none: no system keyboard on phones, typing still works on desktop. */}
            <input
              ref={input}
              id="g-amount"
              className="c-display n-amount"
              inputMode="none"
              autoComplete="off"
              autoFocus
              placeholder="$ 0"
              aria-invalid={tried && !!amountError}
              value={raw ? money(Number(raw)) : ""}
              onChange={(event) => setRaw(digits(event.target.value))}
            />
            <div className="c-keypad" role="group" aria-label="Teclado">
              {keys.map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setRaw((r) => digits(r + key));
                    input.current?.focus();
                  }}
                >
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
            {tried && amountError && (
              <p className="n-help" data-error>
                {amountError}
              </p>
            )}
          </>
        ) : (
          <Field label="Importe" error={tried ? amountError : undefined}>
            <input
              className="i-in n-amount"
              inputMode="numeric"
              autoComplete="off"
              placeholder="$"
              aria-invalid={tried && !!amountError}
              value={raw ? money(Number(raw)) : ""}
              onChange={(event) => setRaw(digits(event.target.value))}
            />
          </Field>
        )}
      </div>
      <div className="g-concept-field">
        <Field label="Concepto" error={tried ? conceptError : undefined}>
          <input
            className="i-in"
            autoComplete="off"
            maxLength={500}
            aria-invalid={tried && !!conceptError}
            value={concept}
            onChange={(event) => setConcept(event.target.value)}
          />
        </Field>
      </div>
      <div className="g-extras">
        <div className="i-field">
          <span className="i-label">Comprobante (opcional)</span>
          <div className="g-attach">
            <label className="n-button g-file">
              {file ? "Cambiar" : "Adjuntar"}
              <input
                key={fileKey}
                type="file"
                accept="image/*,application/pdf"
                onChange={(event) =>
                  pick(event.target.files, () => {
                    event.target.value = "";
                  })
                }
              />
            </label>
            {file && (
              <>
                <span className="g-file-name">{file}</span>
                <button
                  type="button"
                  className="d-link"
                  onClick={() => {
                    setFile("");
                    setFileKey((n) => n + 1);
                  }}
                >
                  Quitar
                </button>
              </>
            )}
          </div>
          <p className="n-help" data-error={fileError ? "" : undefined}>
            {fileError ||
              "JPG, PNG, WebP o PDF · máximo 5 MB. Queda en este celular hasta completar la carga."}
          </p>
        </div>
        <div className="i-field">
          {canCash ? (
            <>
              <label className="g-check">
                <input
                  type="checkbox"
                  checked={cash}
                  onChange={(event) => setCash(event.target.checked)}
                />
                Pagado desde la caja abierta
              </label>
              <p className="n-help">
                {cash && amount > 0
                  ? `Se registra también una salida de caja. Efectivo esperado: ${money(g.cash)} → ${money(g.cash - amount)}${online ? "" : " al sincronizar"}.`
                  : "Si el dinero salió del cajón, el gasto y una salida de caja se guardan juntos."}
              </p>
            </>
          ) : (
            <p className="n-help">
              {perms.cash
                ? "Caja cerrada: para pagar un gasto desde la caja, ábrela primero."
                : need.cash}
            </p>
          )}
        </div>
      </div>
      {!online && (
        <p className="n-help">
          Sin conexión: queda «Por sincronizar» en este celular y no cambia nada más hasta enviarlo.
        </p>
      )}
      <button className="n-primary g-submit" type="submit">
        {online ? "Guardar gasto" : "Guardar en este celular"}
      </button>
    </form>
  );
}

// «10:15 · concepto · detalle · importe»: the row every variant reads the history through.
export function RowBody({ x }: { x: Expense }) {
  const detail = [
    x.who.split(" ")[0],
    x.cash && "Caja",
    x.receipt ? "Con comprobante" : "Sin comprobante",
    x.purchase && "Vinculado",
  ].filter(Boolean);
  return (
    <>
      <time className="g-time">{when(x.at).time}</time>
      <span className="g-what">
        <b>{x.concept}</b>
        <small>{detail.join(" · ")}</small>
      </span>
      <span className="g-state">
        {x.pending && (
          <span className="n-state" data-tone="warn">
            Por sincronizar
          </span>
        )}
      </span>
      <span className="g-amount n-amount">{money(x.amount)}</span>
    </>
  );
}

// Days, newest first. `row` returns the keyed <li>.
export function Days({
  list,
  row,
  empty = "Aún no hay gastos registrados.",
  totals,
}: {
  list: Expense[];
  row: (x: Expense) => ReactNode;
  empty?: string;
  // Gastos per day over the whole list: a paged day reads «1 de 3» instead of looking like the whole day.
  totals?: Record<string, number>;
}) {
  if (!list.length) return <p className="i-empty">{empty}</p>;
  const groups: [string, Expense[]][] = [];
  for (const x of list) {
    const day = when(x.at).day;
    const last = groups.at(-1);
    if (last?.[0] === day) last[1].push(x);
    else groups.push([day, [x]]);
  }
  return (
    <>
      {groups.map(([day, items]) => (
        <section key={day} className="d-day" aria-label={day}>
          <h2>
            {day}{" "}
            <span className="n-count">
              {items.length}
              {totals && totals[day] > items.length ? ` de ${totals[day]}` : ""}
            </span>
          </h2>
          <ul className="g-rows">{items.map(row)}</ul>
        </section>
      ))}
    </>
  );
}

// Link a synced gasto to a synced Inventario entry. Suggests the entry with the same value.
export function LinkBlock({ x, g, perms, online }: VariantProps & { x: Expense }) {
  const linked = g.purchaseOf(x);
  if (linked)
    return (
      <div className="g-link">
        <p className="n-eyebrow">Vinculado con Inventario</p>
        <p>
          <b>{linked.item}</b> · {linked.qty} · entrada {linked.at}
        </p>
        <p className="n-help">
          El vínculo no cuenta de nuevo el importe, las existencias ni la caja.
        </p>
      </div>
    );
  if (!perms.link)
    return (
      <div className="g-link">
        <p className="n-help">{need.link}</p>
      </div>
    );
  if (x.pending)
    return (
      <div className="g-link">
        <p className="n-help">
          Podrás vincular este gasto con una entrada de Inventario cuando se sincronice.
        </p>
      </div>
    );
  const options = [...g.free].sort(
    (a, b) => Number(b.amount === x.amount) - Number(a.amount === x.amount),
  );
  const suggested = options.some((p) => p.amount === x.amount);
  return (
    <div className="g-link">
      <details open={suggested}>
        <summary>Vincular con una entrada de Inventario</summary>
        {options.length === 0 ? (
          <p className="n-help">No hay entradas de Inventario sin vincular.</p>
        ) : (
          <ul className="g-pick">
            {options.map((p) => (
              <li key={p.id}>
                <span>
                  <b>
                    {p.item} · {p.qty}
                  </b>
                  <small>
                    {p.amount ? money(p.amount) : "Sin valor"} · {p.at}
                  </small>
                </span>
                {p.amount === x.amount && (
                  <span className="n-state" data-tone="ok">
                    Mismo valor
                  </span>
                )}
                <button
                  type="button"
                  className="n-button"
                  disabled={!online}
                  onClick={() => g.link(x.id, p.id)}
                >
                  {online ? "Vincular" : "Sin conexión"}
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="n-help">
          Vincula registros que ya existen; no vuelve a contar importes ni caja.
        </p>
      </details>
    </div>
  );
}

// ponytail: «Registró» and «Pago» are shown, but list_business_expenses returns only created_by (an id) and no
// register: it needs the name and the cash flag to read like this (see «Falta para implementar»).
export function Detail({
  x,
  g,
  perms,
  online,
  link = true,
}: VariantProps & { x: Expense; link?: boolean }) {
  return (
    <div className="g-detail">
      <dl className="g-facts">
        <dt>Registró</dt>
        <dd>{x.who}</dd>
        <dt>Jornada</dt>
        <dd>{when(x.at).day}</dd>
        <dt>Pago</dt>
        <dd>{x.cash ? "Desde la caja abierta" : "Fuera de la caja"}</dd>
        <dt>Comprobante</dt>
        <dd>
          {x.receipt ? (
            <>
              <span>{x.receipt}</span>{" "}
              {x.pending ? (
                <span className="n-state">Guardado en este celular</span>
              ) : (
                <button
                  type="button"
                  className="d-link"
                  disabled={!online}
                  onClick={() =>
                    g.say("Se abre en otra pestaña con un enlace que vence en 60 segundos.")
                  }
                >
                  {online ? "Abrir" : "Sin conexión"}
                </button>
              )}
            </>
          ) : (
            "Sin comprobante"
          )}
        </dd>
        <dt>Estado</dt>
        <dd>
          {x.pending ? (
            <>
              <span className="n-state" data-tone="warn">
                Por sincronizar
              </span>{" "}
              <button
                type="button"
                className="d-link"
                disabled={!online}
                onClick={() => g.sync([x.id])}
              >
                {online ? "Sincronizar" : "Sin conexión"}
              </button>
            </>
          ) : (
            "Sincronizado"
          )}
        </dd>
      </dl>
      {(link || x.purchase) && <LinkBlock x={x} g={g} perms={perms} online={online} />}
    </div>
  );
}

// Search + filter over the whole history. Counts always come from the full list, so they never move while typing.
export const filters = [
  ["all", "Todos"],
  ["pending", "Por sincronizar"],
  ["noreceipt", "Sin comprobante"],
] as const;
export type Filter = (typeof filters)[number][0];
const norm = (text: string) =>
  text
    .toLocaleLowerCase("es")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "");
export const narrow = (list: Expense[], q: string, filter: Filter) =>
  list.filter(
    (x) =>
      (filter === "all" || (filter === "pending" ? x.pending : !x.receipt)) &&
      norm(x.concept).includes(norm(q.trim())),
  );

export function Tools({
  g,
  q,
  setQ,
  filter,
  setFilter,
}: {
  g: Gastos;
  q: string;
  setQ: (q: string) => void;
  filter: Filter;
  setFilter: (f: Filter) => void;
}) {
  const counts = {
    all: g.expenses.length,
    pending: g.pending.length,
    noreceipt: g.expenses.filter((x) => !x.receipt).length,
  };
  return (
    <div className="g-tools">
      <input
        className="i-in g-search"
        type="search"
        aria-label="Buscar gasto"
        placeholder="Buscar por concepto…"
        value={q}
        onChange={(event) => setQ(event.target.value)}
      />
      <div className="n-filter" role="group" aria-label="Filtrar gastos">
        {filters.map(([id, label]) => (
          <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>
            {label} {id !== "all" && <span className="n-count">{counts[id]}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}
