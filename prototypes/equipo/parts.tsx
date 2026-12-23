import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, type Frame } from "../marco/ui";
import {
  count,
  effect,
  groups,
  initials,
  label,
  type Device,
  type Equipo,
  type Perms,
  type Person,
  type Preset,
} from "./data";

export type PageProps = { eq: Equipo; frame: Frame };

export function Toast({ eq }: { eq: Equipo }) {
  const { notice, clearNotice } = eq;
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(clearNotice, 4200);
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
        <p className="n-eyebrow">Configuración</p>
        <h1>Equipo</h1>
        <p className="n-lede">
          Quién puede entrar y qué puede hacer. Invita por correo; cada persona entra con un código
          y su dispositivo queda registrado en el primer ingreso.
        </p>
      </div>
      {children && <div className="i-head-actions">{children}</div>}
    </header>
  );
}

// Per UI-REDESIGN.md «Permisos en la navegación»: the route does not 404 or redirect; it explains.
export function Blocked({ frame, title, need }: { frame: Frame; title: string; need: string }) {
  return (
    <div className="n-page">
      <header className="n-head">
        <h1>{title}</h1>
      </header>
      <section className="e-blocked">
        <p>
          Esta persona no puede abrir {title}. Necesitas el permiso «{need}».
        </p>
        <p className="n-help">
          Ahora: Camila Gómez · Caja 1. Quien administra el negocio puede dártelo.
        </p>
        <Link frame={frame} to="inicio" className="n-button">
          Ir a Inicio
        </Link>
      </section>
    </div>
  );
}

export function OfflineStrip({ eq }: { eq: Equipo }) {
  if (eq.online) return null;
  return (
    <p className="i-strip">
      <span className="n-state" data-tone="warn">
        Sin conexión. Puedes ver el equipo; invitar y cambiar permisos necesita conexión.
      </span>
    </p>
  );
}

export function Avatar({ p }: { p: Person }) {
  return (
    <span className="n-avatar" aria-hidden="true" data-pending={!!p.pending}>
      {initials(p)}
    </span>
  );
}

export function PersonState({ p }: { p: Person }) {
  return p.pending ? (
    <span className="n-state" data-tone="warn">
      Invitación pendiente · {p.pending}
    </span>
  ) : (
    <span className="n-state" data-tone="ok">
      Activa
    </span>
  );
}

export function PermSummary({ p }: { p: Person }) {
  const n = count(p.perms);
  if (n === 0) return <>Sin permisos: entra, pero no ve módulos</>;
  if (p.perms["team.manage"] && n === 15) return <>Todos los permisos</>;
  return <>{n} de 15 permisos</>;
}

export function PresetBar({
  presets,
  onPick,
  disabled,
}: {
  presets: Preset[];
  onPick: (p: Perms) => void;
  disabled?: boolean;
}) {
  return (
    <div className="e-presets" role="group" aria-label="Plantillas de permisos">
      <span>Empezar con</span>
      {presets.map((p) => (
        <button
          key={p.id}
          type="button"
          className="n-button"
          disabled={disabled}
          onClick={() => onPick(p.perms)}
        >
          {p.name}
        </button>
      ))}
    </div>
  );
}

// Grouped checkboxes with the real label and what each one allows.
export function PermGroups({
  perms,
  onToggle,
  lock,
}: {
  perms: Perms;
  onToggle: (id: (typeof groups)[number][1][number], on: boolean) => void;
  lock: (id: (typeof groups)[number][1][number]) => string | undefined;
}) {
  return (
    <div className="e-groups">
      {groups.map(([name, ids]) => (
        <fieldset key={name}>
          <legend>{name}</legend>
          {ids.map((id) => {
            const why = lock(id);
            return (
              <label key={id} className="e-perm" title={why}>
                <input
                  type="checkbox"
                  checked={!!perms[id]}
                  disabled={!!why}
                  onChange={(e) => onToggle(id, e.target.checked)}
                />
                <span>
                  {label[id]}
                  <small>{why && perms[id] ? why : effect[id]}</small>
                </span>
              </label>
            );
          })}
        </fieldset>
      ))}
    </div>
  );
}

export function InviteForm({ eq, onDone }: { eq: Equipo; onDone?: () => void }) {
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [perms, setPerms] = useState<Perms>({});
  const [error, setError] = useState<string>();
  function submit(event: FormEvent) {
    event.preventDefault();
    const failed = eq.invite(name, contact, perms);
    setError(failed ?? undefined);
    if (failed) return;
    setName("");
    setContact("");
    setPerms({});
    onDone?.();
  }
  const n = count(perms);
  return (
    <form className="i-form e-invite" onSubmit={submit} noValidate>
      <label className="i-field">
        <span className="i-label">Nombre</span>
        <input
          className="i-in"
          autoComplete="off"
          maxLength={80}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <label className="i-field">
        <span className="i-label">
          Correo
          {error && <span data-error>{error}</span>}
        </span>
        <input
          className="i-in"
          inputMode="email"
          autoComplete="off"
          placeholder="nombre@correo.co"
          value={contact}
          aria-invalid={!!error}
          onChange={(e) => setContact(e.target.value)}
        />
      </label>
      <PresetBar presets={eq.presets} onPick={setPerms} />
      <PermGroups
        perms={perms}
        lock={() => undefined}
        onToggle={(id, on) => setPerms((p) => ({ ...p, [id]: on }))}
      />
      <p className="n-help">
        {n === 0
          ? "Sin permisos podrá entrar, pero no verá ningún módulo."
          : `${n} de 15 permisos.`}{" "}
        Recibirá un código para entrar; no necesita contraseña.
      </p>
      <button className="n-primary" disabled={!name.trim() || !contact.trim()}>
        Invitar
      </button>
    </form>
  );
}

const statusTone = { ok: "ok", soon: "warn", expired: "warn", lost: "warn" } as const;
export function Devices({ eq }: { eq: Equipo }) {
  const name = (id: string) => eq.people.find((p) => p.id === id)?.name?.split(" ")[0] ?? id;
  return (
    <section className="n-section e-devices" aria-labelledby="e-dev">
      <header className="n-section-head">
        <h2 id="e-dev">Dispositivos</h2>
        <span className="n-count">{eq.devices.length}</span>
      </header>
      <p className="n-help">
        Se registran solos en el primer ingreso. Aquí renuevas una autorización o declaras uno
        perdido.
      </p>
      <ul className="e-list">
        {eq.devices.map((d) => (
          <DeviceRow key={d.id} d={d} eq={eq} who={d.holders.map(name).join(", ")} />
        ))}
      </ul>
    </section>
  );
}
function DeviceRow({ d, eq, who }: { d: Device; eq: Equipo; who: string }) {
  return (
    <li className="e-row e-device">
      <div>
        <strong>{d.name}</strong>
        <small>{d.shared ? `Compartido · ${who}` : who}</small>
      </div>
      <span className="n-state" data-tone={statusTone[d.status]}>
        {d.note}
      </span>
      <div className="e-actions">
        {d.status !== "lost" && (
          <>
            <button
              className="n-button"
              disabled={!eq.online || d.status === "ok"}
              onClick={() => eq.deviceAction(d.id, "renew")}
            >
              Renovar
            </button>
            <button
              className="n-button"
              disabled={!eq.online}
              onClick={() => eq.deviceAction(d.id, "lost")}
            >
              Declarar perdido
            </button>
          </>
        )}
      </div>
    </li>
  );
}
