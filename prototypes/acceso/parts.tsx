import { useEffect, useRef, useState, type ReactNode } from "react";
import { CircleAlert } from "lucide-react";
import { initials, type Acceso, type Person } from "./data";

export function Avatar({ x }: { x: Person }) {
  return (
    <span className="n-avatar" aria-hidden="true">
      {x.name ? initials(x.name) : "··"}
    </span>
  );
}

// The way out (Olvidé mi PIN, Pedir otro) sits under the control. On an error that same row tints
// in place and keeps the way out inside.
function Field({
  id,
  label,
  hideLabel,
  error,
  action,
  children,
}: {
  id: string;
  label: string;
  hideLabel?: boolean;
  error?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className={hideLabel ? "a-hidden" : "a-label"}>
        {label}
      </label>
      {children}
      {(error || action) && (
        <div className="f-row" data-error={!!error}>
          {error && (
            <p id={`${id}-note`} className="a-error" role="alert">
              <CircleAlert size={16} aria-hidden="true" />
              <span>{error}</span>
            </p>
          )}
          {action}
        </div>
      )}
    </div>
  );
}

// One real input over six cells: paste, autofill of the code and screen readers work as usual.
export function Digits({
  id,
  label,
  value,
  onChange,
  onDone,
  secret,
  error,
  disabled,
  focus,
  code,
  hideLabel,
  action,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  onDone?: (v: string) => void;
  secret?: boolean;
  error?: string;
  disabled?: boolean;
  focus?: boolean;
  code?: boolean;
  hideLabel?: boolean; // the title already says it; screen readers keep it
  action?: ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (focus && !disabled) input.current?.focus({ preventScroll: true });
  }, [focus, disabled, id]);
  // A full miss stays visible and selected: you see what you typed, and the next digit replaces it.
  const missed = !!error && value.length === 6;
  useEffect(() => {
    if (missed && focus && !disabled) input.current?.select();
  }, [missed, focus, disabled]);
  function set(raw: string) {
    const next = raw.replace(/\D/g, "").slice(0, 6);
    onChange(next);
    if (next.length === 6 && next !== value) onDone?.(next);
  }
  return (
    <Field id={id} label={label} hideLabel={hideLabel} error={error} action={action}>
      <div className="a-digits" data-error={!!error} data-disabled={disabled}>
        <input
          ref={input}
          id={id}
          inputMode="numeric"
          autoComplete={code ? "one-time-code" : "off"}
          value={value}
          disabled={disabled}
          data-secret={secret}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-note` : undefined}
          onChange={(e) => set(e.target.value)}
          onClick={(e) => missed && e.currentTarget.select()}
        />
        {Array.from({ length: 6 }, (_, i) => (
          <span key={i} aria-hidden="true" data-next={i === value.length}>
            {value[i] && (secret ? "•" : value[i])}
          </span>
        ))}
      </div>
    </Field>
  );
}

export function TextField({
  id,
  label,
  value,
  onChange,
  error,
  focus,
  ...rest
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  focus?: boolean;
  autoComplete?: string;
  inputMode?: "email";
  maxLength?: number;
}) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (focus) input.current?.focus({ preventScroll: true });
  }, [focus]);
  return (
    <Field id={id} label={label} error={error}>
      <input
        ref={input}
        id={id}
        className="a-input"
        value={value}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-note` : undefined}
        onChange={(e) => onChange(e.target.value)}
        {...rest}
      />
    </Field>
  );
}

export function usePin(a: Acceso) {
  const [pin, setPin] = useState(a.typed);
  return {
    value: pin,
    onChange: (v: string) => {
      setPin(v);
      if (v && a.error) a.clearError();
    },
    onDone: a.unlock,
  };
}

export function Resend({ a }: { a: Acceso }) {
  return a.wait > 0 ? (
    <span className="a-help a-tab">Pedir otro en {a.wait} s</span>
  ) : (
    <button
      type="button"
      className="a-link"
      disabled={!a.online || a.busy}
      onClick={() => a.send(a.contact)}
    >
      Pedir otro
    </button>
  );
}

// What the connection changes about entering, said where it matters.
export function Notice({ a }: { a: Acceso }) {
  if (a.online) return null;
  return (
    <p className="a-notice n-state" data-tone="warn" role="status">
      {a.blocked ? "Tu acceso sin conexión venció. Conéctate para entrar." : "Sin conexión"}
    </p>
  );
}

// After the door: only what this person can open, and the way back.
export function Inside({ a }: { a: Acceso }) {
  const me = a.me!;
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus(), []);
  return (
    <>
      <aside className="s-side">
        <p className="s-wordmark">
          Nomos<small>{a.business}</small>
        </p>
        <nav className="n-nav a-nav" aria-label="Principal">
          <span className="n-link" aria-current="page">
            Inicio
          </span>
          {me.areas.map((x) => (
            <span key={x} className="n-link">
              {x}
            </span>
          ))}
        </nav>
        <div className="n-profile">
          <Avatar x={me} />
          <span className="a-clip" title={me.name ?? ""}>
            {me.name}
          </span>
        </div>
      </aside>
      <main className="s-main">
        <header className="n-head">
          <p className="n-eyebrow">{a.business}</p>
          <h1 ref={title} tabIndex={-1}>
            Inicio
          </h1>
          <p className="n-lede">
            Entraste como {me.name}.{" "}
            {a.online ? "" : "Sin conexión: lo que registres se guarda aquí."}
          </p>
        </header>
        <button className="n-button" onClick={a.leave}>
          Salir
        </button>
      </main>
    </>
  );
}
