import { useId, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { ChevronDown, Menu, X } from "lucide-react";
import { accentStyle } from "./accent";
import { accounts, areaHref, areas, money, previews, type Account, type Area } from "./demo";
import type { Palette } from "./theme";

// ponytail: semantic markup + behavior only; every variant styles these classes in its own CSS.
export type Frame = {
  area: Area;
  variant: number;
  offline: boolean;
  resolvedTheme: "light" | "dark";
  palette: Palette;
  palettes: readonly Palette[];
  onPaletteChange: (index: number) => void;
  onOffline: () => void;
  onNavigate: (area: Area, href: string) => void;
};

type AreaItem = (typeof areas)[number];

export function Root({
  frame,
  name,
  children,
}: {
  frame: Frame;
  name: string;
  children: ReactNode;
}) {
  return (
    <div
      className={`v v-shell v-${name}`}
      data-theme={frame.resolvedTheme}
      style={accentStyle(frame.palette.accent)}
    >
      <a className="n-skip" href="#main">
        Ir al contenido
      </a>
      {children}
    </div>
  );
}

export function Link({
  frame,
  to,
  className,
  children,
  label,
  onPick,
}: {
  frame: Frame;
  to: Area;
  className?: string;
  children: ReactNode;
  label?: string;
  onPick?: () => void;
}) {
  const href = areaHref(to, frame.variant);
  function navigate(event: MouseEvent<HTMLAnchorElement>) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0)
      return;
    event.preventDefault();
    onPick?.();
    frame.onNavigate(to, href);
  }
  return (
    <a
      href={href}
      className={className}
      aria-label={label}
      aria-current={frame.area === to ? "page" : undefined}
      onClick={navigate}
    >
      {children}
    </a>
  );
}

export function Nav({
  frame,
  items = areas,
  label,
  icons = false,
  onPick,
}: {
  frame: Frame;
  items?: readonly AreaItem[];
  label: string;
  icons?: boolean;
  onPick?: () => void;
}) {
  return (
    <nav className="n-nav" aria-label={label}>
      {items.map(({ id, label, icon: Icon }) => (
        <Link key={id} frame={frame} to={id} className="n-link" onPick={onPick}>
          {icons && <Icon size={18} strokeWidth={1.6} aria-hidden="true" />}
          <span>{label}</span>
        </Link>
      ))}
    </nav>
  );
}

export function MobileMenu({
  frame,
  children,
  items,
}: {
  frame: Frame;
  children?: ReactNode;
  items?: readonly AreaItem[];
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const close = () => dialog.current?.close();
  return (
    <>
      <button
        className="n-icon n-menu-button"
        aria-label="Abrir navegación"
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
      >
        <Menu size={20} strokeWidth={1.6} aria-hidden="true" />
      </button>
      <dialog
        ref={dialog}
        className="n-drawer"
        aria-label="Navegación"
        onClick={(event) => event.target === event.currentTarget && close()}
      >
        <div className="n-drawer-inner">
          <button className="n-icon n-drawer-close" aria-label="Cerrar navegación" onClick={close}>
            <X size={20} strokeWidth={1.6} aria-hidden="true" />
          </button>
          {children}
          <Nav frame={frame} items={items} label="Módulos" onPick={close} />
          <Profile />
        </div>
      </dialog>
    </>
  );
}

export function Profile() {
  return (
    <p className="n-profile">
      <span className="n-avatar" aria-hidden="true">
        CG
      </span>
      <span>
        Camila Gómez
        <small>Mostrador</small>
      </span>
    </p>
  );
}

export function Status({ frame }: { frame: Frame }) {
  return (
    <div className="n-status-wrap">
      <button className="n-status" popoverTarget="n-status-detail" data-offline={frame.offline}>
        <span className="n-dot" aria-hidden="true" />
        {frame.offline ? "Sin conexión" : "En línea"}
        <span className="n-status-pending">· 2 pendientes</span>
      </button>
      <div id="n-status-detail" className="n-popover" popover="auto">
        <p className="n-popover-title">Este dispositivo</p>
        <p role="status">
          {frame.offline
            ? "Sin conexión. Las operaciones se guardan en Mostrador y se enviarán al volver la red."
            : "Red disponible. Dos operaciones esperan sincronizarse."}
        </p>
        <button className="n-button" onClick={frame.onOffline}>
          {frame.offline ? "Restaurar conexión" : "Simular desconexión"}
        </button>
      </div>
    </div>
  );
}

export function Stats() {
  return (
    <dl className="n-stats" aria-label="Resumen del turno">
      <div>
        <dt>Caja</dt>
        <dd>
          Abierta <small>desde las 8:02</small>
        </dd>
      </div>
      <div>
        <dt>Mesas ocupadas</dt>
        <dd>
          2 <small>de 8</small>
        </dd>
      </div>
      <div>
        <dt>Cuentas abiertas</dt>
        <dd>
          4 <small>en este turno</small>
        </dd>
      </div>
    </dl>
  );
}

const filters = ["Todas", "Mesa", "Mostrador"] as const;
const tone = { "Por cobrar": "warn", "En preparación": "info", "En servicio": "ok" } as const;

export function Accounts({
  initial = "Todas",
  showFilters = false,
  title,
  items = accounts,
  detailed = false,
  className = "",
}: {
  initial?: (typeof filters)[number];
  showFilters?: boolean;
  title: string;
  items?: readonly Account[];
  detailed?: boolean;
  className?: string;
}) {
  const [filter, setFilter] = useState(initial);
  const [selected, setSelected] = useState<Account>();
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const visible = items.filter((account) => filter === "Todas" || account.service === filter);

  return (
    <section className={`n-section n-accounts ${className}`} aria-labelledby={`${id}-title`}>
      <header className="n-section-head">
        <h2 id={`${id}-title`}>{title}</h2>
        <p className="n-count">
          {visible.length} {visible.length === 1 ? "cuenta" : "cuentas"}
        </p>
        {showFilters && (
          <div className="n-filter" role="group" aria-label="Filtrar por servicio">
            {filters.map((value) => (
              <button key={value} aria-pressed={filter === value} onClick={() => setFilter(value)}>
                {value === "Mesa" ? "Mesas" : value}
              </button>
            ))}
          </div>
        )}
      </header>
      {detailed && (
        <p className="n-labels" aria-hidden="true">
          <span>Cuenta</span>
          <span>Servicio</span>
          <span>Abierta</span>
          <span>Estado</span>
          <span>Importe</span>
        </p>
      )}
      <ul className="n-rows">
        {visible.map((account) => (
          <li key={account.code}>
            <button
              className="n-row"
              aria-haspopup="dialog"
              onClick={() => {
                setSelected(account);
                dialog.current?.showModal();
              }}
            >
              <span className="n-row-name">
                {account.name}
                <small>
                  {account.code}
                  {!detailed && ` · ${account.time}`}
                </small>
              </span>
              {detailed && (
                <>
                  <span className="n-col">{account.service}</span>
                  <span className="n-col">{account.time}</span>
                </>
              )}
              <span className="n-state" data-tone={tone[account.status]}>
                {account.status}
              </span>
              <span className="n-amount">{money(account.amount)}</span>
            </button>
          </li>
        ))}
      </ul>
      <dialog
        ref={dialog}
        className="n-dialog"
        aria-labelledby={`${id}-detail`}
        onClick={(event) => event.target === event.currentTarget && dialog.current?.close()}
      >
        <header className="n-dialog-head">
          <div>
            <p className="n-eyebrow">
              Cuenta {selected?.code} · {selected?.time}
            </p>
            <h2 id={`${id}-detail`}>{selected?.name}</h2>
          </div>
          <button
            className="n-icon"
            aria-label="Cerrar detalle"
            onClick={() => dialog.current?.close()}
          >
            <X size={18} strokeWidth={1.6} aria-hidden="true" />
          </button>
        </header>
        <ul className="n-lines">
          {selected?.items.map(([name, price]) => (
            <li key={name}>
              {name}
              <span className="n-amount">{money(price)}</span>
            </li>
          ))}
        </ul>
        <p className="n-total">
          Total <span className="n-amount">{selected && money(selected.amount)}</span>
        </p>
      </dialog>
    </section>
  );
}

export function Alerts({ frame }: { frame: Frame }) {
  return (
    <section className="n-section n-alerts" aria-labelledby="alerts-title">
      <header className="n-section-head">
        <h2 id="alerts-title">Por atender</h2>
        <p className="n-count">{frame.offline ? 3 : 2}</p>
      </header>
      <ul className="n-notes">
        {frame.offline && (
          <li className="n-note" role="status">
            <p className="n-note-title" data-tone="warn">
              Sin conexión
            </p>
            <p>Mostrando los últimos datos de este dispositivo.</p>
          </li>
        )}
        <li>
          <details className="n-note">
            <summary>
              <span className="n-note-title" data-tone="warn">
                Una operación por revisar
                <small>Ventas · Cuenta #0138</small>
              </span>
              <ChevronDown size={16} strokeWidth={1.6} aria-hidden="true" />
            </summary>
            <p>El importe de un cobro quedó por confirmar. Revísalo antes de cuadrar el turno.</p>
          </details>
        </li>
        <li>
          <details className="n-note">
            <summary>
              <span className="n-note-title" data-tone="info">
                Dos pendientes de sincronizar
                <small>Guardadas en este dispositivo</small>
              </span>
              <ChevronDown size={16} strokeWidth={1.6} aria-hidden="true" />
            </summary>
            <p>
              Un gasto y una venta siguen en Mostrador. Consulta su estado en{" "}
              <Link frame={frame} to="gastos">
                Gastos
              </Link>{" "}
              o{" "}
              <Link frame={frame} to="pedidos">
                Pedidos
              </Link>
              .
            </p>
          </details>
        </li>
      </ul>
    </section>
  );
}

export function GoTables({ frame }: { frame: Frame }) {
  return (
    <Link frame={frame} to="mesas" className="n-primary">
      Ir a mesas
    </Link>
  );
}

function Summary({ heading, rows }: { heading: string; rows: readonly (readonly string[])[] }) {
  return (
    <section className="n-section" aria-label={heading}>
      <header className="n-section-head">
        <h2>{heading}</h2>
      </header>
      <dl className="n-summary">
        {rows.map(([name, value, note]) => (
          <div key={name}>
            <dt>
              {name}
              <small>{note}</small>
            </dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function AreaPage({ frame }: { frame: Frame }) {
  const area = areas.find(({ id }) => id === frame.area)!;
  const data = previews[frame.area as Exclude<Area, "inicio">];
  return (
    <div className="n-page">
      <header className="n-head">
        <p className="n-eyebrow">{area.group === "servicio" ? "Servicio" : "Gestión"}</p>
        <h1>{area.label}</h1>
        <p className="n-lede">{data.description}</p>
      </header>
      {frame.area === "configuracion" && <Appearance frame={frame} />}
      {"rows" in data ? (
        <Summary heading={data.heading} rows={data.rows} />
      ) : (
        <Accounts
          key={frame.area}
          title={data.heading}
          initial={frame.area === "mesas" ? "Mesa" : "Mostrador"}
        />
      )}
    </div>
  );
}

function Appearance({ frame }: { frame: Frame }) {
  return (
    <section className="n-section n-appearance" aria-labelledby="appearance-title">
      <header className="n-section-head">
        <h2 id="appearance-title">Apariencia</h2>
      </header>
      <fieldset className="n-field">
        <legend>Paleta</legend>
        <div className="n-palettes">
          {frame.palettes.map((palette, index) => (
            <label key={palette.id}>
              <input
                type="radio"
                name="palette"
                checked={frame.palette.id === palette.id}
                onChange={() => frame.onPaletteChange(index)}
              />
              <span className="n-palette-card">
                <span
                  className="n-palette-preview"
                  aria-hidden="true"
                  style={{ background: palette.swatch[0] }}
                >
                  <i style={{ background: palette.swatch[1] }} />
                  <b style={{ background: palette.swatch[2] }} />
                  <b style={{ background: palette.swatch[2] }} />
                  <em style={{ background: palette.accent }} />
                </span>
                {palette.name}
              </span>
            </label>
          ))}
        </div>
        <p className="n-help">Claro u oscuro según el dispositivo · Se guarda en este navegador</p>
      </fieldset>
    </section>
  );
}

export function Footer() {
  return <p className="n-footer">Nomos · Prototipo con datos de ejemplo</p>;
}
