import { type ReactNode, useEffect, useState } from "react";
import { ArrowUpRight, Banknote, BookOpenText, Boxes, ChevronDown, Utensils } from "lucide-react";
import { formatMinorUnits } from "@/business/money";
import {
  operationLinks,
  type HomeAccount,
  type HomeBusiness,
  type HomeData,
  type HomeItem,
} from "./home-data";

// React Compiler cannot lower BigInt literals inside components.
const ZERO = 0n;

export function HomeLink({
  href,
  children,
  primary = false,
}: {
  href: string;
  children: ReactNode;
  primary?: boolean;
}) {
  return (
    <a className={primary ? "home-action" : "home-link"} href={href}>
      {children}
      <ArrowUpRight size={16} aria-hidden="true" />
    </a>
  );
}

export function HomeSection({
  id,
  title,
  detail,
  children,
}: {
  id: string;
  title: string;
  detail?: string;
  children: ReactNode;
}) {
  return (
    <section className="home-section" aria-labelledby={id}>
      <header className="home-section-heading">
        <h2 id={id}>{title}</h2>
        {detail && <span>{detail}</span>}
      </header>
      {children}
    </section>
  );
}

function time(value: string, business: HomeBusiness) {
  return new Intl.DateTimeFormat(business.locale, {
    timeStyle: "short",
    timeZone: business.time_zone,
  }).format(new Date(value));
}

function money(value: bigint | string, business: HomeBusiness) {
  return business.currency
    ? formatMinorUnits(BigInt(value), business.currency, business.locale)
    : null;
}

function AccountItems({
  account,
  data,
  business,
}: {
  account: HomeAccount;
  data: HomeData;
  business: HomeBusiness;
}) {
  const [remote, setRemote] = useState<HomeItem[] | null>();
  const read = data.readAccount;
  useEffect(() => {
    if (!read) return;
    let alive = true;
    void read(account.id).then((items) => {
      if (alive) setRemote(items);
    });
    return () => {
      alive = false;
    };
  }, [account.id, read]);
  const items = read ? remote : (data.cachedItems?.[account.id] ?? null);
  const total = items?.reduce((sum, item) => sum + BigInt(item.line_total_minor_units), ZERO);
  const quantity = new Intl.NumberFormat(business.locale);
  const itemText = items
    ?.slice(0, 3)
    .map((item) =>
      item.quantity === null
        ? item.product_name
        : `${quantity.format(item.quantity)} × ${item.product_name}`,
    )
    .join(" · ");
  return (
    <div className="home-account" aria-live="polite">
      <div>
        <p className="home-kicker">
          {account.table_id
            ? "En mesa"
            : account.service_mode === "takeout"
              ? "Para llevar"
              : "Mostrador"}
        </p>
        <h3>{account.name}</h3>
        <p className="home-muted">
          {items === undefined
            ? "Cargando productos…"
            : items === null
              ? "Productos no disponibles."
              : items.length
                ? itemText
                : "Aún no hay productos en esta cuenta."}
          {items && items.length > 3 ? ` · ${items.length - 3} más` : ""}
        </p>
      </div>
      <div className="home-account-value">
        {total !== undefined && <strong>{money(total, business)}</strong>}
        <span className="home-muted">Abierta a las {time(account.created_at, business)}</span>
      </div>
    </div>
  );
}

export function SalesPanel({ data, business }: { data: HomeData; business: HomeBusiness }) {
  const [selected, setSelected] = useState<string>();
  const accounts = data.accounts?.slice(0, 6);
  const account = accounts?.find(({ id }) => id === selected) ?? accounts?.[0];
  const canOpen = data.cashStatus === "closed" && data.permissions?.["cash.open"];
  const cashLabel =
    data.cashStatus === "open"
      ? "Caja abierta"
      : data.cashStatus === "closed"
        ? "Caja cerrada"
        : "Caja sin confirmar";
  const accountCount = data.accounts?.length;
  return (
    <HomeSection
      id="home-sales"
      title="Turno de ventas"
      detail={
        accountCount
          ? `${accountCount} ${accountCount === 1 ? "cuenta abierta" : "cuentas abiertas"}`
          : undefined
      }
    >
      <div className="home-panel home-sales-panel">
        <div className="home-shift-bar">
          <span className="home-cash" data-status={data.cashStatus}>
            {cashLabel}
          </span>
          {data.openedAt && (
            <span className="home-muted">Desde {time(data.openedAt, business)}</span>
          )}
        </div>
        {account && accounts && !canOpen ? (
          <>
            <div className="home-account-picks" role="group" aria-label="Cuentas abiertas">
              {accounts.map(({ id, name }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={id === account.id}
                  onClick={() => setSelected(id)}
                >
                  {name}
                </button>
              ))}
            </div>
            <AccountItems key={account.id} account={account} data={data} business={business} />
          </>
        ) : (
          <div className="home-account">
            <div>
              <h3>
                {canOpen
                  ? "Abre la caja"
                  : accountCount === 0
                    ? "No hay cuentas abiertas"
                    : "Continúa en Ventas"}
              </h3>
              <p className="home-muted">
                {canOpen
                  ? "Registra el efectivo inicial en Ventas para empezar el turno."
                  : accountCount === 0
                    ? "Puedes consultar o abrir una cuenta desde Ventas."
                    : "Consulta el estado del turno y las acciones disponibles en este celular."}
              </p>
            </div>
          </div>
        )}
        <div className="home-shift-footer">
          <span className="home-muted">
            {account && !canOpen
              ? data.cached
                ? "Datos guardados en este celular"
                : "Vista previa de la cuenta"
              : ""}
          </span>
          <HomeLink href="/ventas" primary>
            {canOpen ? "Abrir caja en Ventas" : "Ir a Ventas"}
          </HomeLink>
        </div>
      </div>
    </HomeSection>
  );
}

const operations = { mesas: Utensils, inventario: Boxes, gastos: Banknote };

export function OperationsPanel({ data, business }: { data: HomeData; business: HomeBusiness }) {
  const links = operationLinks(data);
  const occupied = data.tables?.filter(({ status }) => status === "occupied") ?? [];
  const expense = data.expenses?.[0];
  const quantity = new Intl.NumberFormat(business.locale, { maximumFractionDigits: 6 });
  return (
    <HomeSection id="home-operation" title="Operación">
      <div className="home-operation-grid">
        {links.map(({ key, label, href }) => {
          const Icon = operations[key];
          return (
            <article key={key} className="home-panel home-operation-panel" data-kind={key}>
              <h3>
                <span className="home-glyph">
                  <Icon size={18} aria-hidden="true" />
                </span>
                {label}
              </h3>
              <div className="home-op-body">
                {key === "mesas" &&
                  (data.tables?.length ? (
                    <>
                      <p className="home-stat">
                        <strong>
                          {occupied.length}
                          <small>/{data.tables.length}</small>
                        </strong>{" "}
                        en servicio
                      </p>
                      <p className="home-muted">
                        {occupied.length
                          ? occupied
                              .slice(0, 4)
                              .map(({ name }) => name)
                              .join(" · ")
                          : "Ninguna mesa en servicio"}
                        {occupied.length > 4 ? ` · ${occupied.length - 4} más` : ""}
                      </p>
                      <p className="home-muted">
                        {data.tables.length - occupied.length} disponibles
                      </p>
                    </>
                  ) : (
                    <p className="home-muted">
                      {data.tables
                        ? "Aún no hay mesas."
                        : "No pudimos confirmar el estado de las mesas."}
                    </p>
                  ))}
                {key === "inventario" &&
                  (data.stock?.length ? (
                    <dl className="home-stock">
                      {data.stock.map(({ id, name, base_unit, quantity_on_hand }) => (
                        <div key={id}>
                          <dt>{name}</dt>
                          <dd>
                            {quantity.format(quantity_on_hand)}{" "}
                            {base_unit === "unit" ? "un." : base_unit}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  ) : (
                    <p className="home-muted">
                      {data.stock
                        ? "Aún no hay artículos activos."
                        : "No hay un resumen de existencias disponible."}
                    </p>
                  ))}
                {key === "gastos" &&
                  (expense ? (
                    <>
                      <p className="home-kicker">Último gasto sincronizado</p>
                      <p className="home-stat">
                        <strong>{money(expense.amount_minor_units, business)}</strong>
                      </p>
                      <p className="home-muted">{expense.description}</p>
                    </>
                  ) : (
                    <p className="home-muted">
                      {data.expenses
                        ? "Aún no hay gastos sincronizados."
                        : "No hay un resumen de gastos disponible."}
                    </p>
                  ))}
                {data.cached &&
                  ((key === "mesas" && data.tables) || (key === "inventario" && data.stock)) && (
                    <p className="home-meta-note">Datos guardados en este celular</p>
                  )}
              </div>
              <HomeLink href={href}>
                {key === "mesas"
                  ? "Ir a Mesas"
                  : key === "inventario"
                    ? "Ver existencias"
                    : "Ir a Gastos"}
              </HomeLink>
            </article>
          );
        })}
      </div>
    </HomeSection>
  );
}

export function NotesPanel({ data }: { data: HomeData }) {
  const entries = [
    ...(data.notes ?? []).map((note) => ({
      id: note.id,
      title: note.title,
      meta: "Apunte",
      text: note.body,
      yield: null,
    })),
    ...(data.recipes ?? []).map((recipe) => ({
      id: recipe.id,
      title: recipe.name,
      meta: `Receta · v${recipe.version}`,
      text: recipe.description,
      yield:
        recipe.yield_quantity !== null
          ? `Rinde ${recipe.yield_quantity} ${recipe.yield_unit ?? ""}`.trim()
          : null,
    })),
  ];
  return (
    <HomeSection
      id="home-notes"
      title="Notas y recetas"
      detail={entries.length ? "Recientes" : undefined}
    >
      {entries.length > 0 ? (
        <div className="home-notes-grid">
          {entries.map((entry) => (
            <details key={`${entry.meta}-${entry.id}`} className="home-panel home-note">
              <summary>
                <span className="home-glyph">
                  <BookOpenText size={17} aria-hidden="true" />
                </span>
                <span>
                  <small>{entry.meta}</small>
                  <strong>{entry.title}</strong>
                </span>
                <ChevronDown size={16} aria-hidden="true" />
              </summary>
              <div className="home-note-copy">
                {entry.text && (
                  <p>{entry.text.length > 260 ? `${entry.text.slice(0, 260)}…` : entry.text}</p>
                )}
                {entry.yield && <p>{entry.yield}</p>}
                {!entry.text && !entry.yield && <p>Sin descripción.</p>}
              </div>
            </details>
          ))}
        </div>
      ) : (
        <p className="home-muted">
          {data.notes && data.recipes
            ? "Aún no hay apuntes ni recetas."
            : "No hay vistas previas disponibles."}
        </p>
      )}
      <HomeLink href="/notas">Ir a Notas y recetas</HomeLink>
    </HomeSection>
  );
}
