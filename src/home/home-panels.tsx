import type { ReactNode } from "react";
import { ArrowUpRight } from "lucide-react";
import { formatMinorUnits } from "@/business/money";
import { Empty, Section, State } from "@/business/page";
import { TableKindGlyph } from "@/business/table-kind-glyph";
import { TableFloor, TableTile } from "@/business/table-tile";
import { CashMovementsList, CashOverview } from "@/sales/cash-breakdown";
import { HomeCashActions } from "./home-cash-actions";
import { ReviewHoldBanner } from "./home-reviews";
import { cashLabel, time, type HomeBusiness, type HomeView } from "./home-view";
import type { HomeActions } from "./home-actions";

// React Compiler cannot lower BigInt literals inside components.
const ZERO = 0n;

export const muted = "text-[0.8125rem] text-muted-foreground wrap-anywhere";
export const link =
  "inline-flex min-h-11 w-fit max-w-full items-center gap-1.5 text-[0.8125rem] font-semibold underline decoration-border underline-offset-[3px] hover:decoration-foreground";
const primaryLink =
  "inline-flex min-h-11 w-fit max-w-full items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-[0.8125rem] font-semibold text-foreground transition-transform hover:bg-[color-mix(in_srgb,var(--primary)_82%,var(--foreground)_8%)] active:scale-[0.98]";
const eyebrow = "text-[0.8125rem] text-muted-foreground";

export function HomeLink({
  href,
  children,
  primary = false,
  className = "",
}: {
  href: string;
  children: ReactNode;
  primary?: boolean;
  className?: string;
}) {
  return (
    <a className={`${className} ${primary ? primaryLink : link}`} href={href}>
      {children}
      <ArrowUpRight size={16} aria-hidden="true" />
    </a>
  );
}

const money = (value: bigint | string | number, business: HomeBusiness) =>
  formatMinorUnits(BigInt(value), business.currency, business.locale);

// ── Mesas: one floor, each table a hairline top-view with its state ──

const tableStatus = {
  free: "Libre",
  new: "Recién abierta",
  busy: "En servicio",
  bill: "Por cobrar",
} as const;

export function MesasPlan({
  tables,
  business,
  selectedId,
  onSelect,
  href,
}: {
  tables: NonNullable<HomeView["tables"]>;
  business: HomeBusiness;
  selectedId?: string;
  onSelect: (id: string) => void;
  href: string;
}) {
  const occupied = tables.filter(({ state }) => state !== "free").length;
  return (
    <Section
      id="home-tables"
      title="Mesas"
      count={tables.length ? `${occupied} de ${tables.length} ocupadas` : undefined}
      action={tables.length ? <HomeLink href={href}>Ir a Mesas</HomeLink> : undefined}
    >
      {tables.length ? (
        <TableFloor label="Mesas del salón">
          {tables.map(({ id, name, state, accountId, total }) => {
            const status = tableStatus[state];
            const shared = { name, state: state === "new" ? ("busy" as const) : state, status };
            return accountId ? (
              <TableTile
                key={id}
                {...shared}
                value={total > ZERO ? money(total, business) : undefined}
                label={`${name}, ${status.toLowerCase()}, ver su cuenta`}
                selected={accountId === selectedId}
                onClick={() => onSelect(accountId)}
              />
            ) : (
              <TableTile
                key={id}
                {...shared}
                label={`${name}, ${status.toLowerCase()}, abrir en Mesas`}
                href="/ventas#mesas"
              />
            );
          })}
        </TableFloor>
      ) : (
        <Empty
          title="Arma tu salón"
          art={(["redonda", "cuadrada", "rectangular", "sofa"] as const).map((kind) => (
            <TableKindGlyph key={kind} kind={kind} />
          ))}
          action={
            // Configuración shows its tables only to a business that also sells.
            business.enabled_modules.includes("pedidos") && (
              <HomeLink primary href="/configuracion#business-tables">
                Crear mesas
              </HomeLink>
            )
          }
        >
          Verás de un vistazo qué mesas están libres, cuáles en servicio y cuánto lleva cada cuenta.
        </Empty>
      )}
    </Section>
  );
}

// ── Cuenta: the selected account, read-only; work continues in Ventas ──

function AccountItems({
  account,
  items,
  business,
}: {
  account: HomeView["accounts"][number];
  items: HomeView["items"][string];
  business: HomeBusiness;
}) {
  const total = items.reduce((sum, item) => sum + BigInt(item.line_total_minor_units), ZERO);
  const quantity = new Intl.NumberFormat(business.locale);
  return (
    <div aria-live="polite">
      <p className={eyebrow}>
        {account.table_id
          ? "En mesa"
          : account.service_mode === "takeout"
            ? "Para llevar"
            : "Mostrador"}{" "}
        · Abierta a las {time(account.created_at, business)}
      </p>
      <h3 className="mt-1 font-serif text-[1.625rem] leading-tight font-normal tracking-[-0.01em] wrap-anywhere">
        {account.name}
      </h3>
      {items.length ? (
        <ul className="mt-3 text-[0.8125rem]">
          {items.slice(0, 8).map((item, index) => (
            <li
              key={`${item.product_name}-${index}`}
              className="flex items-baseline justify-between gap-3 border-t border-border py-2"
            >
              <span className="wrap-anywhere">
                {item.quantity === null
                  ? item.product_name
                  : `${quantity.format(item.quantity)} × ${item.product_name}`}
              </span>
              <span className="font-semibold whitespace-nowrap tabular-nums">
                {money(item.line_total_minor_units, business)}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className={`${muted} mt-3 border-t border-border pt-3`}>
          Aún no hay productos en esta cuenta.
        </p>
      )}
      {items.length > 8 && <p className={muted}>{items.length - 8} más en Ventas</p>}
      <p className="mt-1 flex items-baseline justify-between gap-3 border-t border-border pt-3 text-[0.9375rem]">
        Total
        <strong className="font-semibold tabular-nums">{money(total, business)}</strong>
      </p>
    </div>
  );
}

function prompt(canOpen: boolean, accountCount: number) {
  if (canOpen)
    return {
      title: "Abre la caja",
      description: "Registra el efectivo inicial en Ventas para empezar el turno.",
    };
  if (accountCount === 0)
    return {
      title: "No hay cuentas abiertas",
      description: "Puedes consultar o abrir una cuenta desde Ventas.",
    };
  return {
    title: "Continúa en Ventas",
    description: "Consulta el estado del turno y las acciones disponibles en este celular.",
  };
}

export function TurnoPanel({
  data,
  business,
  actions,
  account,
  online,
  onSelect,
  onReview,
  onDirectSale,
}: {
  data: HomeView;
  business: HomeBusiness;
  actions: HomeActions;
  account?: HomeView["accounts"][number];
  online: boolean;
  onSelect: (id: string) => void;
  onReview?: () => void;
  onDirectSale?: () => void;
}) {
  const canOpen = data.cashStatus === "closed" && data.canManageCash;
  const shown = account && !canOpen ? account : undefined;
  const { title, description } = prompt(canOpen, data.accounts.length);
  const { accounts, cashSummary, reviewCases } = data;
  const tableOf = (tableId?: string | null) => data.tables?.find(({ id }) => id === tableId)?.name;
  const hasAccounts = accounts.length > 0 && !canOpen;
  return (
    <section
      aria-label="Cuenta del turno"
      className="min-w-0 rounded-lg border border-border bg-card p-5"
    >
      {!shown && onReview && reviewCases.length > 0 && (
        <ReviewHoldBanner cases={reviewCases} onReview={onReview} />
      )}
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <State tone={data.cashStatus === "open" ? "ok" : "warn"}>
          {cashLabel(data.cashStatus)}
        </State>
        <div className="flex items-baseline gap-3">
          {data.openedAt && <span className={muted}>Desde {time(data.openedAt, business)}</span>}
          {shown && cashSummary && (
            <button
              type="button"
              className="text-[0.8125rem] font-semibold text-muted-foreground underline decoration-border underline-offset-[3px] hover:text-foreground"
              onClick={() => onSelect(shown.id)}
            >
              Ver caja
            </button>
          )}
        </div>
      </div>
      {hasAccounts && (
        <div
          className="mt-3 mb-4 flex flex-wrap gap-x-2.5 gap-y-1 border-b border-border"
          role="group"
          aria-label="Cuentas abiertas"
        >
          {accounts.slice(0, 6).map(({ id, name, table_id }) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === shown?.id}
              className="min-h-11 rounded-t-md border-b-2 border-transparent px-2 py-1 text-[0.8125rem] font-semibold text-muted-foreground wrap-anywhere hover:bg-muted aria-pressed:border-foreground aria-pressed:text-foreground"
              onClick={() => onSelect(id)}
            >
              {/* Accounts of different tables often share a name. */}
              {[tableOf(table_id), name].filter(Boolean).join(" · ")}
            </button>
          ))}
        </div>
      )}
      {shown ? (
        <AccountItems account={shown} items={data.items[shown.id] ?? []} business={business} />
      ) : !canOpen && cashSummary ? (
        <div className="mt-3 grid gap-5">
          <CashOverview
            summary={cashSummary}
            business={business}
            pendingCount={data.pending}
            online={online}
            compact
          />
          <CashMovementsList
            movements={cashSummary.movements}
            business={business}
            limit={3}
            compact
          />
          <HomeCashActions
            summary={cashSummary}
            business={business}
            canCollect={data.canCharge}
            canClose={data.canManageCash}
            online={online}
            pendingCount={data.pending}
            onRecordMovement={actions.recordCashMovement}
            onCloseCash={actions.closeCash}
          />
        </div>
      ) : (
        <div className="mt-3">
          <h3 className="font-serif text-[1.625rem] leading-tight font-normal tracking-[-0.01em]">
            {title}
          </h3>
          <p className={`${muted} mt-1`}>{description}</p>
        </div>
      )}
      <div className="mt-3 flex justify-end">
        <div className="flex flex-wrap items-center gap-2">
          {onDirectSale && (
            <button
              type="button"
              onClick={onDirectSale}
              className="inline-flex min-h-11 items-center rounded-lg border border-border bg-background px-3.5 text-[0.8125rem] font-semibold text-foreground transition-colors hover:bg-muted"
            >
              Venta directa
            </button>
          )}
          <HomeLink href="/ventas" primary>
            {canOpen ? "Abrir caja en Ventas" : "Ir a Ventas"}
          </HomeLink>
        </div>
      </div>
    </section>
  );
}

// ── Gestión: one sentence per module; detail lives in the module ──

/** What a module without anything recorded is for, and where its first step is. */
const firstSteps = {
  inventario: {
    text: "Controla lo que compras y entérate de qué falta reponer.",
    label: "Añadir artículo",
    href: "/inventario#administracion",
  },
  gastos: {
    text: "Anota lo que pagas, con la foto de su comprobante.",
    label: "Registrar gasto",
    href: "/gastos",
  },
  notas: {
    text: "Guarda recetas y apuntes para todo el equipo.",
    label: "Escribir apunte",
    href: "/notas",
  },
} as const;

/** One sentence per module, empty while it has nothing recorded. */
function sentences(data: HomeView, business: HomeBusiness) {
  const quantity = new Intl.NumberFormat(business.locale, { maximumFractionDigits: 6 });
  const stock = data.stock ?? [];
  const stockOut = stock.filter((item) => item.quantity <= 0);
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: business.time_zone });
  const todayKey = day.format(new Date());
  const expenses = data.expenses ?? [];
  // Without permission to see who recorded an expense its date does not arrive either.
  const partial = expenses.some(({ recordedAt }) => !recordedAt);
  const today = expenses.filter(
    ({ recordedAt }) => recordedAt && day.format(new Date(recordedAt)) === todayKey,
  );
  const last = expenses[0];
  let gastos = "";
  if (today.length) {
    const sum = today.reduce((total, { amount }) => total + amount, 0);
    const noReceipt = today.filter(({ receipt }) => !receipt).length;
    gastos = `${partial ? "Registraste hoy" : "Hoy"} ${money(sum, business)} en ${today.length} ${
      today.length === 1 ? "gasto" : "gastos"
    }${noReceipt ? ` · ${noReceipt} sin comprobante` : ""}`;
  } else if (last?.recordedAt) {
    gastos = `${partial ? "Tu último gasto" : "Último gasto"} ${money(last.amount, business)} · ${last.description}`;
  } else if (last) {
    gastos = `${expenses.length} ${expenses.length === 1 ? "gasto registrado" : "gastos registrados"}`;
  }
  return {
    inventario: stockOut.length
      ? `${stockOut.length} ${stockOut.length === 1 ? "artículo por reponer" : "artículos por reponer"}: ${stockOut
          .slice(0, 3)
          .map(({ name }) => name)
          .join(", ")}`
      : stock.length
        ? stock
            .slice(0, 3)
            .map(
              (item) =>
                `${item.name} ${quantity.format(item.quantity)} ${item.unit === "unit" ? "u" : item.unit}`,
            )
            .join(" · ")
        : "",
    gastos,
    notas: data.note
      ? `Último apunte: ${data.note.name}`
      : data.recipe
        ? `Receta: ${data.recipe.name} · v${data.recipe.version}`
        : "",
  };
}

const titles = { inventario: "Inventario", gastos: "Gastos", notas: "Notas" } as const;

export function GestionPanel({ data, business }: { data: HomeView; business: HomeBusiness }) {
  const text = sentences(data, business);
  const rows = data.links.filter(
    (entry): entry is typeof entry & { key: keyof typeof titles } => entry.key in titles,
  );
  if (!rows.length) return null;
  return (
    <Section id="home-management" title="Gestión">
      <ul>
        {rows.map(({ key, href }) => (
          <li key={key}>
            <a
              href={text[key] ? href : firstSteps[key].href}
              className="group -mx-3 grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-5 gap-y-0.5 rounded-lg px-3 py-3.5 transition-colors hover:bg-muted min-[600px]:grid-cols-[7.5rem_minmax(0,1fr)_auto]"
            >
              <b className="font-semibold">{titles[key]}</b>
              <span className="col-start-1 font-serif text-[1.0625rem] text-muted-foreground min-[600px]:col-start-auto">
                {text[key] || firstSteps[key].text}
                {!text[key] && (
                  <span className="mt-1 block font-sans text-[0.8125rem] font-semibold text-foreground underline decoration-border underline-offset-[3px] group-hover:decoration-foreground">
                    {firstSteps[key].label}
                  </span>
                )}
              </span>
              <span
                className="col-start-2 row-start-1 text-faint transition-transform group-hover:translate-x-0.5 min-[600px]:col-start-auto min-[600px]:row-start-auto"
                aria-hidden="true"
              >
                →
              </span>
            </a>
          </li>
        ))}
      </ul>
    </Section>
  );
}
