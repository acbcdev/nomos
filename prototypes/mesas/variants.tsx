import { useEffect, type ComponentType } from "react";
import { money } from "../marco/demo";
import { Receipt } from "../inicio/cobro";
import { methods, useSalon, type Salon } from "../inicio/salon";
import { DirectComposer, SoldList } from "../inicio/salon-ui";
import type { Look } from "./glyphs";
import { Floor, Overlays } from "./parts";
import { Actual, Carta, Comanda, Modos, type SideProps } from "./sidebars";
import {
  attention,
  attentionOf,
  order,
  readyUnits,
  totalOf,
  waiting,
  type Account,
  type Service,
} from "./model";

function Page({
  service,
  action,
  children,
}: {
  service: Service;
  action: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="n-page m-fill" aria-busy={service.loading}>
      <header className="n-head m-page-head">
        <h1>Mesas</h1>
        {action}
      </header>
      {service.noCash && (
        <p className="m-banner" role="status">
          <span className="n-state" data-tone="warn">
            La caja está cerrada. Ábrela para atender o abrir cuentas.
          </span>
          <button className="n-primary">Abrir caja</button>
        </p>
      )}
      {service.offline && (
        <p className="m-banner" role="status">
          <span className="n-state" data-tone="warn">
            Sin conexión. Lo que hagas queda guardado y se envía al volver la red.
          </span>
        </p>
      )}
      {children}
      <Overlays service={service} />
    </div>
  );
}

function OpenAccounts({ service }: { service: Service }) {
  const list = order.flatMap((kind) =>
    service.accounts
      .filter((a) => attentionOf(a, service.payFirst) === kind)
      .sort((a, b) => a.time.localeCompare(b.time)),
  );
  const owed = service.accounts.filter((a) => !a.paid).reduce((sum, a) => sum + totalOf(a), 0);
  return (
    <div className="m-card">
      <header className="m-queue-head">
        <h2>Por atender</h2>
        <p>
          Por cobrar{" "}
          {service.loading ? (
            <span className="m-ghost" />
          ) : (
            <span className="n-amount">{money(owed)}</span>
          )}
        </p>
      </header>
      {service.loading ? (
        <ul aria-label="Cargando las cuentas">
          {[0, 1, 2, 3].map((i) => (
            <li key={i} className="m-task" aria-hidden="true">
              <b className="m-ghost" />
              <span>
                <i className="m-ghost" />
                <i className="m-ghost" />
              </span>
              <span className="m-ghost" />
            </li>
          ))}
        </ul>
      ) : list.length ? (
        <ul>
          {list.map((a) => (
            <Task key={a.id} state service={service} a={a} open={() => service.select(a.id)} />
          ))}
        </ul>
      ) : (
        <p className="m-why">Toca una mesa libre para abrir la primera.</p>
      )}
    </div>
  );
}

// Under the floor: what the shift has collected, what is still owed, and the direct sales.
function Shift({ service, salon }: { service: Service; salon: Salon }) {
  const paid = [...salon.paid, ...service.charged];
  if (service.loading)
    return (
      <div className="m-shift m-shift-loading" aria-hidden="true">
        <span className="m-ghost" />
        <span className="m-ghost" />
        <span className="m-ghost" />
      </div>
    );
  return (
    <div className="m-shift">
      <dl className="m-figures" aria-label="Cobrado en el turno">
        <div>
          <dt>Cobrado en el turno</dt>
          <dd className="n-amount">{money(paid.reduce((sum, p) => sum + p.total, 0))}</dd>
        </div>
        {methods.map((method) => {
          const total = paid
            .filter((p) => p.method === method)
            .reduce((sum, p) => sum + p.total, 0);
          return total ? (
            <div key={method}>
              <dt>{method}</dt>
              <dd className="n-amount">{money(total)}</dd>
            </div>
          ) : null;
        })}
      </dl>
      <SoldList salon={salon} />
    </div>
  );
}

// Panel: organised by place. Floor stays; the account sits beside it.
function Panel({
  service,
  look,
  Side,
}: {
  service: Service;
  look: Look;
  Side: ComponentType<SideProps>;
}) {
  const own = useSalon();
  // The shared demo shift already has two tickets; a fresh shift starts without them.
  const fresh = service.state === "empty" || service.noCash;
  const salon = fresh
    ? {
        ...own,
        sold: own.sold.filter((t) => t.code !== "#0139" && t.code !== "#0141"),
        paid: own.paid.slice(2),
      }
    : own;
  // Open on a table with an account, so the sidebar under review is on screen.
  useEffect(() => {
    if (!service.loading && service.accounts[0]) service.select(service.accounts[0].id);
  }, []);
  const a = salon.draft || salon.receipt ? null : service.selected;
  return (
    <Page
      service={service}
      action={
        <button
          className="n-primary"
          disabled={service.noCash || service.loading}
          onClick={() => {
            service.select(null);
            salon.newDirect();
          }}
        >
          + Venta directa
        </button>
      }
    >
      <div className="m-split-view">
        <div className="m-left">
          <Floor
            service={service}
            look={look}
            onPick={() => (salon.cancelDraft(), salon.clearReceipt())}
          />
          <Shift service={service} salon={salon} />
        </div>
        <aside className="m-side" aria-label="Cuenta">
          {salon.draft ? (
            <div className="m-card">
              <DirectComposer salon={salon} />
            </div>
          ) : salon.receipt ? (
            <Receipt salon={salon} />
          ) : a ? (
            <Side key={a.id} service={service} account={a} />
          ) : (
            <OpenAccounts service={service} />
          )}
        </aside>
      </div>
    </Page>
  );
}

function Task({
  service,
  a,
  open,
  state,
}: {
  service: Service;
  a: Account;
  open: () => void;
  state?: boolean;
}) {
  const kind = attentionOf(a, service.payFirst);
  const lines = a.lines.filter((l) =>
    kind === "deliver" ? l.ready : kind === "prepare" ? l.qty - l.ready - l.delivered : true,
  );
  const what = lines
    .map((l) => {
      const n =
        kind === "deliver" ? l.ready : kind === "prepare" ? l.qty - l.ready - l.delivered : l.qty;
      return `${n} ${l.name}`;
    })
    .join(", ");
  const action = {
    deliver: [`Servir ${readyUnits(a)}`, () => service.deliver(a.id, null)],
    prepare: ["Listo", () => service.prepare(a.id, null)],
    pay: [`Cobrar ${money(totalOf(a))}`, () => service.pay(a.id)],
    capture: ["Agregar", open],
  }[kind] as [string, () => void];
  return (
    <li className="m-task">
      <button className="m-task-open" onClick={open}>
        <b>{a.table.slice(-2)}</b>
        <span>
          <span className="m-task-name" title={what}>
            {what || "Sin productos todavía"}
          </span>
          <small title={a.name}>
            {state && (
              <span className="n-state" data-tone={attention[kind].tone}>
                {attention[kind].label}
              </span>
            )}
            {state && " · "}
            {waiting(a.time)}
            {!a.name.startsWith("Cuenta ") && ` · ${a.name}`}
            {service.payFirst && a.paid && " · cobrada"}
          </small>
        </span>
      </button>
      <button
        className="n-button m-task-go"
        disabled={service.noCash && (kind === "pay" || kind === "capture")}
        onClick={action[1]}
      >
        {action[0]}
      </button>
    </li>
  );
}

// Same floor; what is compared is the sidebar.
export const variants = [
  { name: "Actual", Side: Actual },
  { name: "Modos", Side: Modos },
  { name: "Comanda", Side: Comanda },
  { name: "Carta", Side: Carta },
].map((v) => ({ ...v, look: "encajada" as const, View: Panel }));
