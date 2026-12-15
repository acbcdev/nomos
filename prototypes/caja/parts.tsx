import { useEffect, useRef, useState, type FormEvent } from "react";
import { Delete } from "lucide-react";
import { money } from "../marco/demo";
import { deviceOptions, here, permissionName, type Caja, type Direction } from "./caja";

const digits = (value: string) => value.replace(/\D/g, "").replace(/^0+/, "").slice(0, 8);
const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "000", "0"];
const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${money(Math.abs(n))}`;

function Amount({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (raw: string) => void;
}) {
  return (
    <div className="k-field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        inputMode="numeric"
        autoComplete="off"
        placeholder="$ 0"
        value={value ? money(Number(value)) : ""}
        onChange={(event) => onChange(digits(event.target.value))}
      />
    </div>
  );
}

export function Status({ caja }: { caja: Caja }) {
  const { register, partial, hasLost, online } = caja;
  if (!register) return null;
  return (
    <p className="n-state" data-tone={partial ? "warn" : "ok"}>
      {hasLost
        ? "Faltan datos del celular perdido"
        : !online
          ? "Total parcial · sin conexión"
          : partial
            ? "Total parcial · movimientos sin sincronizar"
            : "Total conciliado"}
    </p>
  );
}

// Efectivo esperado = fondo + ventas en efectivo + entradas − retiros. Only cash counts.
export function Summary({ caja }: { caja: Caja }) {
  const { register, expected, cashSales, moved } = caja;
  if (!register) return null;
  return (
    <div className="k-summary">
      <div className="k-sum-head">
        <p className="n-eyebrow">Efectivo esperado</p>
        <p className="k-big n-amount">{money(expected)}</p>
        <Status caja={caja} />
      </div>
      <dl className="c-cash k-dl">
        <dt>Fondo inicial · {register.openedAt}</dt>
        <dd className="n-amount">{money(register.opening)}</dd>
        <dt>Ventas en efectivo</dt>
        <dd className="n-amount">{signed(cashSales)}</dd>
        <dt>Entradas</dt>
        <dd className="n-amount">{signed(moved.in)}</dd>
        <dt>Retiros</dt>
        <dd className="n-amount">{signed(-moved.out)}</dd>
      </dl>
      <p className="n-help">Nequi, Bre-B y tarjeta se informan aparte; no pasan por la caja.</p>
    </div>
  );
}

export function Devices({ caja }: { caja: Caja }) {
  const label = {
    active: "En turno",
    finished: "Terminó su turno",
    lost: "Reportado como perdido",
  } as const;
  const tone = { active: "ok", finished: undefined, lost: "warn" } as const;
  return (
    <ul className="k-devices" aria-label="Celulares de esta caja">
      {caja.devices.map(({ name, status }) => (
        <li key={name}>
          <span>
            {name}
            {name === here && <small> · este celular</small>}
          </span>
          <span className="n-state" data-tone={tone[status]}>
            {label[status]}
          </span>
        </li>
      ))}
    </ul>
  );
}

const filters = [
  ["all", "Todos"],
  ["in", "Entradas"],
  ["out", "Retiros"],
] as const;
export function Movements({ caja, limit }: { caja: Caja; limit?: number }) {
  const [filter, setFilter] = useState<(typeof filters)[number][0]>("all");
  const [all, setAll] = useState(false);
  const rows = caja.movements.filter((m) => filter === "all" || m.direction === filter);
  const shown = limit && !all ? rows.slice(0, limit) : rows;
  return (
    <div>
      <header className="n-section-head">
        <h3 className="k-h3">Movimientos</h3>
        <span className="n-count">{rows.length}</span>
        <div className="n-filter" role="group" aria-label="Filtrar movimientos">
          {filters.map(([id, name]) => (
            <button key={id} aria-pressed={filter === id} onClick={() => setFilter(id)}>
              {name}
            </button>
          ))}
        </div>
      </header>
      {shown.length ? (
        <ul className="k-list">
          {shown.map((m) => (
            <li key={m.id} className="n-row">
              <span className="n-row-name">
                {m.reason}
                <small>
                  {m.time} · {m.actor} · {m.device}
                </small>
              </span>
              {m.pending ? (
                <span className="n-state" data-tone="warn">
                  Sin sincronizar
                </span>
              ) : (
                <span className="n-state">{m.direction === "in" ? "Entrada" : "Retiro"}</span>
              )}
              <span className="n-amount">
                {signed(m.direction === "in" ? m.amount : -m.amount)}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="n-help k-empty">Sin movimientos en este filtro.</p>
      )}
      {limit && rows.length > limit && (
        <button className="n-button k-more" onClick={() => setAll(!all)}>
          {all ? "Ver menos" : `Ver los ${rows.length} movimientos`}
        </button>
      )}
    </div>
  );
}

export function MoveForm({ caja, onDone }: { caja: Caja; onDone: () => void }) {
  const [direction, setDirection] = useState<Direction>("out");
  const [raw, setRaw] = useState("");
  const [reason, setReason] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.querySelector("input")?.focus(), []);
  const ok = Number(raw) > 0 && !!reason.trim();
  function submit(event: FormEvent) {
    event.preventDefault();
    if (ok && caja.move(direction, Number(raw), reason)) onDone();
  }
  return (
    <form className="k-form" onSubmit={submit} aria-label="Nuevo movimiento">
      <div className="n-filter k-dir" role="group" aria-label="Tipo de movimiento">
        {(
          [
            ["out", "Retiro"],
            ["in", "Entrada"],
          ] as const
        ).map(([id, name]) => (
          <button
            type="button"
            key={id}
            aria-pressed={direction === id}
            onClick={() => setDirection(id)}
          >
            {name}
          </button>
        ))}
      </div>
      <div ref={input}>
        <Amount id="mv-amount" label="Importe" value={raw} onChange={setRaw} />
      </div>
      <div className="k-field">
        <label htmlFor="mv-reason">Concepto</label>
        <input
          id="mv-reason"
          autoComplete="off"
          placeholder={direction === "out" ? "Ej. compra de hielo" : "Ej. cambio para el turno"}
          value={reason}
          onChange={(event) => setReason(event.target.value.slice(0, 60))}
        />
      </div>
      {!caja.online && (
        <p className="n-help">
          Sin conexión: se guarda en este celular y no suma al total hasta sincronizar.
        </p>
      )}
      <div className="k-actions">
        <button type="button" className="n-button" onClick={onDone}>
          Cancelar
        </button>
        <button className="n-primary" disabled={!ok}>
          {ok
            ? `Registrar ${direction === "out" ? "retiro" : "entrada"} de ${money(Number(raw))}`
            : "Registrar"}
        </button>
      </div>
    </form>
  );
}

export function OpenForm({ caja }: { caja: Caja }) {
  const [raw, setRaw] = useState("180000");
  const [picked, setPicked] = useState<string[]>([here]);
  const ok = !!raw && picked.includes(here) && caja.online && caja.canOpen;
  return (
    <form
      className="k-form k-open"
      onSubmit={(event) => {
        event.preventDefault();
        if (ok) caja.open(Number(raw), picked);
      }}
    >
      <Amount id="open-fund" label="Fondo inicial" value={raw} onChange={setRaw} />
      <fieldset className="k-field">
        <legend>Celulares en esta caja</legend>
        {deviceOptions.map((name) => (
          <label key={name} className="k-check">
            <input
              type="checkbox"
              checked={picked.includes(name)}
              disabled={name === here}
              onChange={(event) =>
                setPicked((all) =>
                  event.target.checked ? [...all, name] : all.filter((n) => n !== name),
                )
              }
            />
            {name}
            {name === here && <small> · este celular</small>}
          </label>
        ))}
      </fieldset>
      {!caja.online ? <p className="n-help">Abrir la caja necesita conexión.</p> : null}
      <button className="n-primary k-wide" disabled={!ok}>
        Abrir caja con {raw ? money(Number(raw)) : "$ 0"}
      </button>
    </form>
  );
}

// Counted cash with the same keypad sheet as the cobro (chosen 2026-12-12).
function CloseSheet({ caja, onBack }: { caja: Caja; onBack: () => void }) {
  const [raw, setRaw] = useState("");
  const [reason, setReason] = useState("");
  const ref = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  }, []);
  const diff = Number(raw) - caja.expected;
  const ok = !!raw && (!caja.hasLost || !!reason.trim());
  return (
    <dialog
      ref={ref}
      className="c-sheet"
      aria-label="Cerrar caja"
      onClose={onBack}
      onClick={(event) => event.target === event.currentTarget && ref.current?.close()}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (ok) caja.close(Number(raw), reason);
        }}
      >
        <header className="c-sheet-head">
          <p className="n-eyebrow">Efectivo esperado</p>
          <p className="c-sheet-total n-amount">{money(caja.expected)}</p>
        </header>
        <label className="c-label" htmlFor="close-counted">
          Efectivo contado
        </label>
        <input
          ref={input}
          id="close-counted"
          className="c-display n-amount"
          inputMode="none"
          autoComplete="off"
          autoFocus
          placeholder="$ 0"
          value={raw ? money(Number(raw)) : ""}
          onChange={(event) => setRaw(digits(event.target.value))}
        />
        <div className="h-quick c-tenders">
          <button
            type="button"
            className="n-button"
            aria-pressed={raw === String(caja.expected)}
            onClick={() => setRaw(String(caja.expected))}
          >
            Igual al esperado
          </button>
        </div>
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
          <button type="button" aria-label="Borrar" onClick={() => setRaw((r) => r.slice(0, -1))}>
            <Delete size={20} strokeWidth={1.6} aria-hidden="true" />
          </button>
        </div>
        {raw && (
          <p className="k-diff n-state" data-tone={diff === 0 ? "ok" : "warn"} role="status">
            {diff === 0 ? "Cuadra" : diff > 0 ? `Sobran ${money(diff)}` : `Faltan ${money(-diff)}`}
          </p>
        )}
        {caja.hasLost && (
          <div className="k-field">
            <label htmlFor="close-reason">Motivo del cierre sin el celular perdido</label>
            <input
              id="close-reason"
              autoComplete="off"
              value={reason}
              onChange={(event) => setReason(event.target.value.slice(0, 80))}
            />
            <p className="n-help">El cierre queda incompleto y pasa a «Por revisar».</p>
          </div>
        )}
        <div className="c-sheet-actions">
          <button type="button" className="n-button" onClick={() => ref.current?.close()}>
            Volver
          </button>
          <button className="n-primary" disabled={!ok}>
            {ok ? "Cerrar caja" : caja.hasLost && raw ? "Indica el motivo" : "Indica lo contado"}
          </button>
        </div>
      </form>
    </dialog>
  );
}

function ClosedNote({ caja }: { caja: Caja }) {
  const c = caja.closed!;
  const diff = c.counted - c.expected;
  return (
    <div className="k-closed" role="status">
      <p className="n-eyebrow">Caja cerrada</p>
      <p className="k-big">
        {diff === 0 ? "Cuadró" : diff > 0 ? `Sobran ${money(diff)}` : `Faltan ${money(-diff)}`}
      </p>
      <dl className="c-cash k-dl">
        <dt>Esperado</dt>
        <dd className="n-amount">{money(c.expected)}</dd>
        <dt>Contado</dt>
        <dd className="n-amount">{money(c.counted)}</dd>
      </dl>
      {c.incomplete && (
        <p className="n-state" data-tone="warn">
          Cierre incompleto · {c.reason}. Quedó en «Por revisar».
        </p>
      )}
      <p className="n-help">Las cuentas abiertas siguen en el siguiente turno.</p>
      {caja.canOpen && (
        <button className="n-button" onClick={caja.clearClosed}>
          Abrir otra caja
        </button>
      )}
    </div>
  );
}

// Everything caja does, with no opinion about where it sits. `compact` = Sección (inline, short).
export function CajaBody({
  caja,
  compact = false,
  narrow = false,
}: {
  caja: Caja;
  compact?: boolean;
  narrow?: boolean;
}) {
  const [moving, setMoving] = useState(false);
  const [closing, setClosing] = useState(false);
  if (!caja.register)
    return caja.closed ? (
      <ClosedNote caja={caja} />
    ) : caja.canOpen ? (
      <OpenForm caja={caja} />
    ) : (
      <p className="n-help">La caja está por abrir. Abrirla requiere «{permissionName.open}».</p>
    );
  return (
    <div className={`k-body${compact ? " k-compact" : ""}${narrow ? " k-narrow" : ""}`}>
      <div className="k-main">
        <Summary caja={caja} />
        <div className="k-actions k-bar">
          {caja.canMove ? (
            <button className="n-button" aria-expanded={moving} onClick={() => setMoving(!moving)}>
              Nuevo movimiento
            </button>
          ) : (
            <p className="n-help">Registrar movimientos requiere «{permissionName.collect}».</p>
          )}
          {caja.pending > 0 && caja.online && (
            <button className="n-button" onClick={caja.sync}>
              Sincronizar
            </button>
          )}
          {caja.canOpen ? (
            <button
              className="n-primary k-close"
              disabled={!caja.canClose}
              onClick={() => setClosing(true)}
            >
              Cerrar caja
            </button>
          ) : (
            <p className="n-help">Cerrar la caja requiere «{permissionName.open}».</p>
          )}
        </div>
        {caja.blockers.map((b) => (
          <p key={b} className="n-help k-blocker">
            {b}
          </p>
        ))}
        {!compact && <Devices caja={caja} />}
      </div>
      <div className="k-ledger">
        {moving && <MoveForm caja={caja} onDone={() => setMoving(false)} />}
        <Movements caja={caja} limit={compact ? 3 : undefined} />
      </div>
      {closing && <CloseSheet caja={caja} onBack={() => setClosing(false)} />}
    </div>
  );
}
