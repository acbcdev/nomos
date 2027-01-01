import { useRef, useState, type MouseEvent, type ReactNode } from "react";
import {
  ArrowDownUp,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  House,
  Menu,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import type { Accent } from "./accent";
import { IdentityMark, type Identity } from "./identity-mark";
import type { Theme } from "./theme";
import { areaHref, areas, type Area } from "./demo";

export type FrameProps = {
  area: Area;
  variant: number;
  identity: Identity;
  offline: boolean;
  accent: Accent | null;
  theme: Theme;
  resolvedTheme: Exclude<Theme, "system">;
  onThemeChange: (theme: Theme) => void;
  defaultAccent: Accent;
  onAccentChange: (accent: Accent | null) => void;
  onOffline: () => void;
  onNavigate: (area: Area, href: string) => void;
};

export function AreaLink({
  frame,
  to,
  children,
  className,
  label,
  afterNavigate,
}: {
  frame: FrameProps;
  to: Area;
  children: ReactNode;
  className?: string;
  label?: string;
  afterNavigate?: () => void;
}) {
  const href = areaHref(to, frame.variant);
  function navigate(event: MouseEvent<HTMLAnchorElement>) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0)
      return;
    event.preventDefault();
    afterNavigate?.();
    frame.onNavigate(to, href);
  }
  return (
    <a
      href={href}
      className={className}
      aria-label={label}
      onClick={navigate}
      aria-current={frame.area === to ? "page" : undefined}
    >
      {children}
    </a>
  );
}

export function Brand({ frame }: { frame: FrameProps }) {
  return (
    <AreaLink to="inicio" frame={frame} className="brand" label="Nomos · Café Laurel, inicio">
      <span className="brand-icon">
        <IdentityMark identity={frame.identity} />
      </span>
      <span className="brand-copy">
        <strong>Nomos</strong>
        <small>Café Laurel</small>
      </span>
    </AreaLink>
  );
}

export function Profile() {
  return (
    <div className="profile">
      <span className="avatar" aria-hidden="true">
        CG
      </span>
      <span>
        <strong>Camila Gómez</strong>
        <small>Dispositivo · Mostrador</small>
      </span>
    </div>
  );
}

export function NavLinks({
  frame,
  filter = areas,
  close,
  label = "Módulos",
}: {
  frame: FrameProps;
  filter?: readonly (typeof areas)[number][];
  close?: () => void;
  label?: string;
}) {
  return (
    <nav className="area-links" aria-label={label}>
      {filter.map(({ id, icon: Icon, label }) => (
        <AreaLink to={id} frame={frame} key={id} className="area-link" afterNavigate={close}>
          <span className="nav-glyph">
            <Icon size={17} aria-hidden="true" />
          </span>
          <span>{label}</span>
        </AreaLink>
      ))}
    </nav>
  );
}

export function Crumbs({ frame }: { frame: FrameProps }) {
  const area = areas.find(({ id }) => id === frame.area)!;
  return (
    <div className="crumbs">
      <AreaLink frame={frame} to="inicio" label="Ir al inicio">
        <House size={16} aria-hidden="true" />
      </AreaLink>
      <ChevronRight size={13} aria-hidden="true" />
      <span>{area.label}</span>
    </div>
  );
}

export function Status({ frame }: { frame: FrameProps }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const Connection = frame.offline ? WifiOff : Wifi;
  return (
    <div
      className="connection"
      onKeyDown={(event) => {
        if (open && event.key === "Escape") {
          setOpen(false);
          trigger.current?.focus();
        }
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={trigger}
        className="connection-button"
        aria-expanded={open}
        aria-controls="connection-detail"
        data-offline={frame.offline}
        onClick={() => setOpen(!open)}
      >
        <span className="connection-dot" aria-hidden="true" />
        <Connection size={16} aria-hidden="true" />{" "}
        <span>{frame.offline ? "Sin conexión" : "En línea"}</span>
        <ChevronDown size={13} aria-hidden="true" />
      </button>
      <div id="connection-detail" className="connection-detail" hidden={!open}>
        <strong>Estado de este dispositivo</strong>
        <p role="status">
          {frame.offline
            ? "Sin conexión. Las operaciones de este ejemplo seguirían guardadas en Mostrador."
            : "Red disponible. Aún hay operaciones pendientes de sincronizar."}
        </p>
        <button className="demo-button" onClick={frame.onOffline}>
          {frame.offline ? "Restaurar conexión" : "Simular desconexión"}
        </button>
      </div>
    </div>
  );
}

export function Pending() {
  return (
    <span className="pending" title="2 operaciones pendientes de sincronización">
      <ArrowDownUp size={15} aria-hidden="true" />{" "}
      <span>
        <b>2</b> pendientes
      </span>
    </span>
  );
}

export function MobileNav({ frame }: { frame: FrameProps }) {
  const modal = useRef<HTMLDialogElement>(null);
  return (
    <div className="mobile-nav">
      <button
        className="icon-button"
        aria-label="Abrir navegación"
        aria-haspopup="dialog"
        onClick={() => modal.current?.showModal()}
      >
        <Menu size={19} aria-hidden="true" />
      </button>
      <dialog
        ref={modal}
        className="demo-dialog mobile-drawer"
        aria-labelledby="nav-title"
        onClick={(event) => {
          if (event.target === event.currentTarget) modal.current?.close();
        }}
      >
        <div className="dialog-inner">
          <header className="dialog-heading">
            <h2 id="nav-title">Navegación</h2>
            <button
              className="icon-button"
              aria-label="Cerrar navegación"
              onClick={() => modal.current?.close()}
            >
              <X size={19} aria-hidden="true" />
            </button>
          </header>
          <NavLinks frame={frame} close={() => modal.current?.close()} />
          <Profile />
        </div>
      </dialog>
    </div>
  );
}

export function OpenArea({
  frame,
  to,
  children,
  primary = false,
}: {
  frame: FrameProps;
  to: Area;
  children: ReactNode;
  primary?: boolean;
}) {
  return (
    <AreaLink to={to} frame={frame} className={primary ? "primary-action" : "text-action"}>
      {children}
      <ArrowUpRight size={16} aria-hidden="true" />
    </AreaLink>
  );
}
