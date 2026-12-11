import { useRef, useState } from "react";
import {
  Armchair,
  ArrowDownUp,
  ArrowUpRight,
  ChevronDown,
  ClipboardCheck,
  Clock3,
  ShoppingBag,
  TriangleAlert,
  X,
} from "lucide-react";
import { OpenArea, type FrameProps } from "./chrome";
import { accounts, money, type Account } from "./demo";

const filters = ["Todas", "Mesa", "Mostrador"] as const;

export function AccountList({
  initial = "Todas",
  showFilters = false,
}: {
  initial?: (typeof filters)[number];
  showFilters?: boolean;
}) {
  const [filter, setFilter] = useState(initial);
  const [selected, setSelected] = useState<Account>();
  const dialog = useRef<HTMLDialogElement>(null);
  const visible = accounts.filter((account) => filter === "Todas" || account.service === filter);

  return (
    <section
      id="cuentas-turno"
      tabIndex={-1}
      className="panel account-panel"
      aria-labelledby="accounts-title"
    >
      <div className="panel-heading">
        <div>
          <h2 id="accounts-title">
            <span className="panel-stamp" aria-hidden="true">
              01
            </span>
            {showFilters ? "Cuentas abiertas" : initial === "Mesa" ? "Salón" : "Mostrador"}
          </h2>
          <p>
            {visible.length} {visible.length === 1 ? "cuenta" : "cuentas"} en este turno
          </p>
        </div>
        {showFilters && (
          <div className="filters" role="group" aria-label="Filtrar cuentas por tipo de servicio">
            {filters.map((value) => (
              <button key={value} aria-pressed={filter === value} onClick={() => setFilter(value)}>
                {value === "Mesa" ? "Mesas" : value}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="account-labels" aria-hidden="true">
        <span>Cuenta</span>
        <span>Estado</span>
        <span>Importe</span>
      </div>
      <ul className="account-list" aria-label={`${visible.length} cuentas`}>
        {visible.map((account) => {
          const Icon = account.service === "Mesa" ? Armchair : ShoppingBag;
          return (
            <li key={account.code}>
              <button
                className="account-row"
                aria-haspopup="dialog"
                onClick={() => {
                  setSelected(account);
                  dialog.current?.showModal();
                }}
              >
                <span className="account-name">
                  <span className="glyph small">
                    <Icon size={16} aria-hidden="true" />
                  </span>
                  <span>
                    <strong>{account.name}</strong>
                    <small>
                      {account.code} · {account.time}
                    </small>
                  </span>
                </span>
                <span className="account-status" data-status={account.status}>
                  {account.status}
                </span>
                <span className="account-total">
                  {money(account.amount)} <ArrowUpRight size={15} aria-hidden="true" />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <dialog
        ref={dialog}
        className="demo-dialog account-dialog"
        aria-labelledby="account-detail-title"
        onClick={(event) => {
          if (event.currentTarget === event.target) dialog.current?.close();
        }}
      >
        <div className="dialog-inner">
          <header className="dialog-heading">
            <div>
              <p className="micro">Cuenta {selected?.code}</p>
              <h2 id="account-detail-title">{selected?.name ?? "Detalle de la cuenta"}</h2>
            </div>
            <button
              className="icon-button"
              aria-label="Cerrar detalle"
              onClick={() => dialog.current?.close()}
            >
              <X size={19} aria-hidden="true" />
            </button>
          </header>
          {selected && <AccountItems account={selected} />}
        </div>
      </dialog>
    </section>
  );
}

function AccountItems({ account }: { account: Account }) {
  return (
    <>
      <ul className="preview-rows">
        {account.items.map(([name, price]) => (
          <li key={name}>
            {name}
            <strong>{money(price)}</strong>
          </li>
        ))}
      </ul>
      <p className="dialog-total">
        Total <strong>{money(account.amount)}</strong>
      </p>
    </>
  );
}

export function Alerts({ frame }: { frame: FrameProps }) {
  return (
    <section
      id="avisos-turno"
      tabIndex={-1}
      className="panel alerts-panel"
      aria-labelledby="alerts-title"
    >
      <div className="panel-heading">
        <div>
          <h2 id="alerts-title">
            <span className="panel-stamp" aria-hidden="true">
              02
            </span>
            Por atender
          </h2>
          <p>Lo que necesita tu atención</p>
        </div>
        <span className="count">{frame.offline ? 3 : 2}</span>
      </div>
      {frame.offline && (
        <div className="notice offline-notice" role="status">
          <span className="notice-label">
            <span className="glyph small warning">
              <TriangleAlert size={16} aria-hidden="true" />
            </span>
            <span>
              <strong>Sin conexión</strong>
              <small>Últimos datos disponibles</small>
            </span>
          </span>
        </div>
      )}
      <details className="notice">
        <summary>
          <span className="notice-label">
            <span className="glyph small warning">
              <ClipboardCheck size={16} aria-hidden="true" />
            </span>
            <span>
              <strong>Una operación por revisar</strong>
              <small>Ventas · Cuenta #0138</small>
            </span>
          </span>
          <ChevronDown size={16} aria-hidden="true" />
        </summary>
        <p>
          El importe de un cobro quedó por confirmar. Revisa la operación antes de cuadrar el turno.
        </p>
      </details>
      <details className="notice">
        <summary>
          <span className="notice-label">
            <span className="glyph small neutral">
              <ArrowDownUp size={16} aria-hidden="true" />
            </span>
            <span>
              <strong>Dos pendientes de sincronizar</strong>
              <small>Guardadas en este dispositivo</small>
            </span>
          </span>
          <ChevronDown size={16} aria-hidden="true" />
        </summary>
        <p>
          Un gasto y una venta siguen guardados en Mostrador. Consulta su estado en Gastos o
          Pedidos.
        </p>
        <div className="notice-actions">
          <OpenArea frame={frame} to="gastos">
            Gastos
          </OpenArea>
          <OpenArea frame={frame} to="pedidos">
            Pedidos
          </OpenArea>
        </div>
      </details>
      <div className="alert-foot">
        <Clock3 size={14} aria-hidden="true" />{" "}
        {frame.offline ? "Última consulta: 10:44 a. m." : "Corte del turno · 10:45 a. m."}
      </div>
    </section>
  );
}
