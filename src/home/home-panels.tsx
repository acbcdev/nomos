import { type ReactNode, useEffect, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { formatMinorUnits } from "@/business/money";
import { Section, State } from "@/business/page";
import { TableFloor, TableTile } from "@/business/table-tile";
import { CashMovementsList, CashOverview } from "@/sales/cash-breakdown";
import { HomeCashActions } from "./home-cash-actions";
import { ReviewHoldBanner } from "./home-reviews";
import {
  cashLabel,
  time,
  type HomeAccount,
  type HomeBusiness,
  type HomeData,
  type HomeItem,
} from "./read-home";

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

function money(value: bigint | string, business: HomeBusiness) {
  return business.currency
    ? formatMinorUnits(BigInt(value), business.currency, business.locale)
    : null;
}

type Accounts = NonNullable<HomeData["accounts"]>;

// ── Mesas: one floor, each table a hairline top-view with its state ──

export function MesasPlan({
  tables,
  accounts,
  cachedItems,
  business,
  selectedId,
  onSelect,
  href,
  cached,
}: {
  tables: HomeData["tables"];
  accounts: HomeData["accounts"];
  cachedItems?: HomeData["cachedItems"];
  business?: HomeBusiness;
  selectedId?: string;
  onSelect: (id: string) => void;
  href: string;
  cached: boolean;
}) {
  const occupied = tables?.filter(({ status }) => status === "occupied").length ?? 0;
  return (
    <Section
      id="home-tables"
      title="Mesas"
      count={tables?.length ? `${occupied} de ${tables.length} ocupadas` : undefined}
      action={<HomeLink href={href}>Ir a Mesas</HomeLink>}
    >
      {tables?.length ? (
        <TableFloor label="Mesas del salón">
          {tables.map((table) => {
            const busy = table.status === "occupied";
            const account = accounts?.find(({ table_id }) => table_id === table.id);
            const items = account ? cachedItems?.[account.id] : undefined;
            const total = items?.reduce(
              (sum, item) => sum + BigInt(item.line_total_minor_units),
              ZERO,
            );
            const allDelivered =
              items &&
              items.length > 0 &&
              items.every((item) => item.service_status === "delivered");
            const state = !busy ? "free" : allDelivered ? "bill" : "busy";
            const status = !busy
              ? "Libre"
              : allDelivered
                ? "Por cobrar"
                : items && items.length === 0
                  ? "Recién abierta"
                  : "En servicio";
            const value =
              business && total !== undefined && total > ZERO ? money(total, business) : undefined;
            return account ? (
              <TableTile
                key={table.id}
                name={table.name}
                state={state}
                status={status}
                value={value ?? undefined}
                label={`${table.name}, ${status.toLowerCase()}, ver su cuenta`}
                selected={account.id === selectedId}
                onClick={() => onSelect(account.id)}
              />
            ) : (
              <TableTile
                key={table.id}
                name={table.name}
                state={state}
                status={status}
                label={`${table.name}, ${status.toLowerCase()}, abrir en Mesas`}
                href="/ventas#mesas"
              />
            );
          })}
        </TableFloor>
      ) : (
        <p className={muted}>
          {tables ? "Aún no hay mesas." : "No pudimos confirmar el estado de las mesas."}
        </p>
      )}
      {cached && tables?.length ? (
        <p className="mt-2 text-xs text-faint">Datos guardados en este celular</p>
      ) : null}
    </Section>
  );
}

// ── Cuenta: the selected account, read-only; work continues in Ventas ──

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
      {items?.length ? (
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
          {items === undefined
            ? "Cargando productos…"
            : items === null
              ? "Productos no disponibles."
              : "Aún no hay productos en esta cuenta."}
        </p>
      )}
      {items && items.length > 8 && <p className={muted}>{items.length - 8} más en Ventas</p>}
      {total !== undefined && (
        <p className="mt-1 flex items-baseline justify-between gap-3 border-t border-border pt-3 text-[0.9375rem]">
          Total
          <strong className="font-semibold tabular-nums">{money(total, business)}</strong>
        </p>
      )}
    </div>
  );
}

function prompt(canOpen: boolean, accountCount: number | undefined) {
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
  accounts,
  account,
  online = true,
  onSelect,
  onReview,
  onDirectSale,
  onRefresh,
}: {
  data: HomeData;
  business: HomeBusiness;
  accounts?: Accounts;
  account?: Accounts[number];
  online?: boolean;
  onSelect: (id: string) => void;
  onReview?: () => void;
  onDirectSale?: () => void;
  onRefresh?: () => void;
}) {
  const canOpen = Boolean(data.cashStatus === "closed" && data.permissions?.["cash.open"]);
  const shown = account && !canOpen ? account : undefined;
  const { title, description } = prompt(canOpen, data.accounts?.length);
  const cashSummary = data.cashSummary ?? null;
  const hasAccounts = Boolean(accounts?.length && !canOpen);
  const reviewCases = data.reviewCases ?? [];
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
      {hasAccounts && accounts && (
        <div
          className="mt-3 mb-4 flex flex-wrap gap-x-2.5 gap-y-1 border-b border-border"
          role="group"
          aria-label="Cuentas abiertas"
        >
          {accounts.slice(0, 6).map(({ id, name }) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === shown?.id}
              className="min-h-11 rounded-t-md border-b-2 border-transparent px-2 py-1 text-[0.8125rem] font-semibold text-muted-foreground wrap-anywhere hover:bg-muted aria-pressed:border-foreground aria-pressed:text-foreground"
              onClick={() => onSelect(id)}
            >
              {name}
            </button>
          ))}
        </div>
      )}
      {shown ? (
        <AccountItems key={shown.id} account={shown} data={data} business={business} />
      ) : !canOpen && cashSummary ? (
        <div className="mt-3 grid gap-5">
          <CashOverview
            summary={cashSummary}
            business={business}
            pendingCount={data.pending.pedidos}
            online={online}
            compact
          />
          <CashMovementsList
            movements={cashSummary.movements}
            pendingMovements={data.pendingCashMovements}
            business={business}
            limit={3}
            compact
          />
          <HomeCashActions
            summary={cashSummary}
            business={business}
            permissions={data.permissions}
            online={online}
            pendingCount={data.pending.pedidos}
            onRecordMovement={
              data.recordCashMovement
                ? async (input) => {
                    const result = await data.recordCashMovement!(input);
                    if (result.ok) onRefresh?.();
                    return result;
                  }
                : undefined
            }
            onCloseCash={
              data.closeCash
                ? async (input) => {
                    const result = await data.closeCash!(input);
                    if (result.ok) onRefresh?.();
                    return result;
                  }
                : undefined
            }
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
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <span className="text-xs text-faint">
          {shown ? (data.cached ? "Datos guardados en este celular" : "") : ""}
        </span>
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

function sentences(data: HomeData, business: HomeBusiness) {
  const quantity = new Intl.NumberFormat(business.locale, { maximumFractionDigits: 6 });
  const stockOut = data.stock?.filter(({ quantity_on_hand }) => quantity_on_hand === 0) ?? [];
  const todayKey = new Intl.DateTimeFormat("en-CA", { timeZone: business.time_zone }).format(
    new Date(),
  );
  const todayExpenses =
    data.expenses?.filter(
      ({ recorded_at }) =>
        new Intl.DateTimeFormat("en-CA", { timeZone: business.time_zone }).format(
          new Date(recorded_at),
        ) === todayKey,
    ) ?? [];
  const expense = data.expenses?.[0];
  const note = data.notes?.[0];
  const recipe = data.recipes?.[0];
  let gastosText: string;
  if (todayExpenses.length > 0) {
    const sum = todayExpenses.reduce((acc, item) => acc + BigInt(item.amount_minor_units), ZERO);
    const noReceipt = todayExpenses.filter((item) => !item.receipt_path).length;
    gastosText = `Hoy ${money(sum, business)} en ${todayExpenses.length} ${
      todayExpenses.length === 1 ? "gasto" : "gastos"
    }${noReceipt > 0 ? ` · ${noReceipt} sin comprobante` : ""}`;
  } else if (expense) {
    gastosText = `Último gasto ${money(expense.amount_minor_units, business)} · ${expense.description}`;
  } else if (data.expenses) {
    gastosText = "Aún no hay gastos sincronizados.";
  } else {
    gastosText = "No hay un resumen de gastos disponible.";
  }
  return {
    inventario: stockOut.length
      ? `${stockOut.length} ${stockOut.length === 1 ? "artículo por reponer" : "artículos por reponer"}: ${stockOut
          .slice(0, 3)
          .map(({ name }) => name)
          .join(", ")}`
      : data.stock?.length
        ? data.stock
            .slice(0, 3)
            .map(
              ({ name, base_unit, quantity_on_hand }) =>
                `${name} ${quantity.format(quantity_on_hand)} ${base_unit === "unit" ? "u" : base_unit}`,
            )
            .join(" · ")
        : data.stock
          ? "Aún no hay artículos activos."
          : "No hay un resumen de existencias disponible.",
    gastos: gastosText,
    notas: note
      ? `Último apunte: ${note.title}`
      : recipe
        ? `Receta: ${recipe.name} · v${recipe.version}`
        : data.notes && data.recipes
          ? "Aún no hay apuntes ni recetas."
          : "No hay vistas previas disponibles.",
  };
}

const titles = { inventario: "Inventario", gastos: "Gastos", notas: "Notas" } as const;

export function GestionPanel({ data, business }: { data: HomeData; business: HomeBusiness }) {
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
              href={href}
              className="group -mx-3 grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-5 gap-y-0.5 rounded-lg px-3 py-3.5 transition-colors hover:bg-muted min-[600px]:grid-cols-[7.5rem_minmax(0,1fr)_auto]"
            >
              <b className="font-semibold">{titles[key]}</b>
              <span className="col-start-1 font-serif text-[1.0625rem] text-muted-foreground min-[600px]:col-start-auto">
                {text[key]}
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
