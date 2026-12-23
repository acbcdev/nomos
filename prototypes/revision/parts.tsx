import { useState, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import type { Frame } from "../marco/ui";
import { Link } from "../marco/ui";
import { money } from "../marco/demo";
import { kindName, permName, type Case, type Choice, type Field, type Revision } from "./data";

const blocksLabel = (c: Case) => (c.caja ? `Bloquea el cierre de ${c.caja}` : "Bloquea el cierre");

export function Tag({ c }: { c: Case }) {
  return (
    <p className="rv-tag">
      <span className="n-state" data-tone={c.blocks ? "warn" : "info"}>
        {kindName[c.kind]}
      </span>
      <span>{c.caja ? `${c.caja} · ${c.when}` : c.when}</span>
      {c.blocks && <span className="rv-blocks">{blocksLabel(c)}</span>}
    </p>
  );
}

export function Facts({ c }: { c: Case }) {
  return (
    <dl className="rv-facts">
      {c.facts.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

const valid = (f: Field, v: string) =>
  f.type === "datetime" ? v !== "" : /^\d+$/.test(v) && Number(v) > 0;

// One decision form for every case: pick what happened, fill what the choice needs, give a motivo.
export function Decide({
  c,
  rev,
  big = false,
  submitLabel = "Resolver",
  onResolved,
}: {
  c: Case;
  rev: Revision;
  big?: boolean;
  submitLabel?: string;
  onResolved?: () => void;
}) {
  const [choiceId, setChoiceId] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [values, setValues] = useState<Record<string, string>>({});
  const locked = rev.lockedBy();
  if (locked) return <p className="n-help rv-locked">Resolverlo requiere «{permName[locked]}».</p>;

  const choice = c.choices.find(({ id }) => id === choiceId);
  const valueOf = (f: Field) => values[f.key] ?? f.initial;
  const missing = [
    !choice && "qué pasó",
    ...(choice?.fields ?? [])
      .filter((f) => !valid(f, valueOf(f)))
      .map((f) => f.label.toLowerCase()),
    !reason.trim() && "motivo",
  ].filter(Boolean);
  const blockedChoice = choice && rev.choiceLockedBy(choice);
  const ready = rev.online && missing.length === 0 && !blockedChoice;

  function submit() {
    if (!choice || !ready) return;
    if (rev.resolve(c, choice, reason)) onResolved?.();
  }

  return (
    <form
      className={`rv-decide${big ? " rv-big" : ""}`}
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <fieldset className="rv-choices">
        <legend>Qué pasó</legend>
        {c.choices.map((ch: Choice) => {
          const needs = rev.choiceLockedBy(ch);
          return (
            <label key={ch.id} className="rv-choice" data-locked={!!needs || undefined}>
              <input
                type="radio"
                name={`choice-${c.id}`}
                checked={choiceId === ch.id}
                disabled={!!needs}
                onChange={() => setChoiceId(ch.id)}
              />
              <span>
                {ch.label}
                <small>{needs ? `Requiere «${permName[needs]}».` : ch.effect}</small>
              </span>
            </label>
          );
        })}
      </fieldset>
      {choice?.fields?.map((f) => (
        <label key={f.key} className="rv-field">
          <span>{f.label}</span>
          <span className="rv-input">
            {f.type === "money" && <b aria-hidden="true">$</b>}
            <input
              {...(f.type === "datetime"
                ? { type: "datetime-local" }
                : { inputMode: "numeric" as const })}
              value={valueOf(f)}
              aria-invalid={!valid(f, valueOf(f)) || undefined}
              onChange={(event) => setValues((all) => ({ ...all, [f.key]: event.target.value }))}
            />
          </span>
          {f.type === "money" && valid(f, valueOf(f)) && (
            <small className="n-help">{money(Number(valueOf(f)))}</small>
          )}
        </label>
      ))}
      <label className="rv-field">
        <span>
          Motivo <small>Queda en el historial con tu nombre.</small>
        </span>
        <textarea
          rows={2}
          maxLength={500}
          value={reason}
          placeholder="Qué pasó, en una frase"
          onChange={(event) => setReason(event.target.value)}
        />
      </label>
      <div className="rv-submit">
        <button className="n-primary" disabled={!ready}>
          {submitLabel}
        </button>
        <p className="n-help" aria-live="polite">
          {!rev.online
            ? "Sin conexión: resolver necesita la red."
            : missing.length
              ? `Falta: ${missing.join(", ")}.`
              : ""}
        </p>
      </div>
    </form>
  );
}

export function DoneList({ rev }: { rev: Revision }) {
  if (!rev.done.length) return <p className="n-help">Todavía no hay casos resueltos.</p>;
  return (
    <ul className="rv-done">
      {rev.done.map((d) => (
        <li key={d.id}>
          <p>
            <b>{d.title}</b> · {kindName[d.kind]}
          </p>
          <p>{d.choice}</p>
          <p className="rv-quote">«{d.reason}»</p>
          <p className="n-help">
            {d.by} · {d.at}
          </p>
        </li>
      ))}
    </ul>
  );
}

export function NoAccess({ frame }: { frame: Frame }) {
  return (
    <section className="rv-noaccess" aria-label="Sin permiso en Por revisar">
      <h2>Sin permiso en Por revisar</h2>
      <p>Para ver y resolver estos casos necesitas el permiso «{permName.review}».</p>
      <p className="n-help">Sesión activa: Camila Gómez · Caja 1</p>
      <Link frame={frame} to="inicio" className="rv-link">
        Ir a Inicio
      </Link>
    </section>
  );
}

export const OfflineLine = ({ rev }: { rev: Revision }) =>
  rev.online ? null : (
    <p className="n-state rv-offline" data-tone="warn" role="status">
      Sin conexión: revisar necesita la red. Esto es lo último que se cargó; resolver vuelve con la
      conexión.
    </p>
  );

export function Toast({ rev }: { rev: Revision }) {
  return (
    <p key={rev.toast.n} className="h-toast" role="status">
      {rev.toast.text}
    </p>
  );
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

// Inicio › Por atender with one row that leads to the Por revisar page (Panel and Cola).
export function AlertsWithLink({
  frame,
  rev,
  onOpen,
}: {
  frame: Frame;
  rev: Revision;
  onOpen: () => void;
}) {
  const n = rev.visible.length;
  return (
    <AlertsShell frame={frame} count={(n ? 1 : 0) + 1 + (frame.offline ? 1 : 0)}>
      {n > 0 && (
        <li>
          <button className="rv-alert" onClick={onOpen}>
            <span className="n-note-title" data-tone={rev.blocking ? "warn" : "info"}>
              {plural(n, "caso por revisar", "casos por revisar")}
              <small>
                {rev.blocking && rev.canReview
                  ? `${plural(rev.blocking, "bloquea", "bloquean")} el cierre de caja`
                  : [...new Set(rev.visible.map((c) => kindName[c.kind]))].join(" · ")}
              </small>
            </span>
            <ChevronRight size={16} strokeWidth={1.6} aria-hidden="true" />
          </button>
        </li>
      )}
    </AlertsShell>
  );
}

// Inicio › Por atender listing the cases themselves (En contexto).
export function AlertsWithCases({
  frame,
  rev,
  openId,
  onOpen,
}: {
  frame: Frame;
  rev: Revision;
  openId: string | null;
  onOpen: (id: string) => void;
}) {
  const [all, setAll] = useState(false);
  const shown = all ? rev.visible : rev.visible.slice(0, 4);
  return (
    <AlertsShell frame={frame} count={rev.visible.length + 1 + (frame.offline ? 1 : 0)}>
      {shown.map((c) => (
        <li key={c.id}>
          <button className="rv-alert" aria-pressed={openId === c.id} onClick={() => onOpen(c.id)}>
            <span className="n-note-title" data-tone={c.blocks ? "warn" : "info"}>
              {kindName[c.kind]}
              <small>
                {c.title}
                {c.blocks
                  ? ` · bloquea el cierre${c.caja ? ` de ${c.caja}` : ""}`
                  : c.caja
                    ? ` · ${c.caja}`
                    : ""}
              </small>
            </span>
            <ChevronRight size={16} strokeWidth={1.6} aria-hidden="true" />
          </button>
        </li>
      ))}
      {rev.visible.length > 4 && (
        <li>
          <button className="h-more rv-more" onClick={() => setAll(!all)}>
            {all ? "Ver menos" : `Ver los ${rev.visible.length}`}
          </button>
        </li>
      )}
    </AlertsShell>
  );
}

function AlertsShell({
  frame,
  count,
  children,
}: {
  frame: Frame;
  count: number;
  children: ReactNode;
}) {
  return (
    <section className="n-section n-alerts" aria-labelledby="alerts-title">
      <header className="n-section-head">
        <h2 id="alerts-title">Por atender</h2>
        <p className="n-count">{count}</p>
      </header>
      <ul className="n-notes">
        {frame.offline && (
          <li className="n-note" role="status">
            <p className="n-note-title" data-tone="warn">
              Sin conexión
            </p>
            <p>Mostrando los últimos datos guardados.</p>
          </li>
        )}
        {children}
        <li className="n-note">
          <p className="n-note-title" data-tone="info">
            Dos pendientes de sincronizar
            <small>Guardadas sin conexión</small>
          </p>
        </li>
      </ul>
    </section>
  );
}
