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
  className = "",
}: {
  href: string;
  children: ReactNode;
  primary?: boolean;
  className?: string;
}) {
  return (
    <a
      className={`${className} ${primary ? "inline-flex min-h-11 w-fit max-w-full items-center gap-1.5 rounded-[10px] bg-primary px-3.5 py-2 text-[0.8125rem] font-bold text-primary-foreground transition-transform hover:bg-[color-mix(in_srgb,var(--primary)_82%,var(--foreground)_8%)] active:scale-[0.98]" : "inline-flex min-h-11 w-fit max-w-full items-center gap-1.5 text-[0.8125rem] font-bold text-accent-ink underline-offset-4 hover:underline"}`}
      href={href}
    >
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
    <section className="min-w-0" aria-labelledby={id}>
      <header className="mb-2 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
        <h2
          id={id}
          className="font-serif text-[1.375rem] leading-tight font-normal tracking-[-0.01em]"
        >
          {title}
        </h2>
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
    <div
      className="flex min-h-24 min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2.5"
      aria-live="polite"
    >
      <div>
        <p className="text-[0.625rem] font-extrabold tracking-[0.09em] text-muted-foreground uppercase">
          {account.table_id
            ? "En mesa"
            : account.service_mode === "takeout"
              ? "Para llevar"
              : "Mostrador"}
        </p>
        <h3 className="mt-0.5 mb-1 font-serif text-[clamp(23px,2.6vw,35px)] font-normal tracking-[-0.02em] wrap-anywhere">
          {account.name}
        </h3>
        <p className="text-[0.8125rem] text-muted-foreground wrap-anywhere">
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
      <div className="grid tabular-nums">
        {total !== undefined && (
          <strong className="text-[clamp(19px,2.4vw,28px)] font-bold wrap-anywhere">
            {money(total, business)}
          </strong>
        )}
        <span className="text-[0.8125rem] text-muted-foreground wrap-anywhere">
          Abierta a las {time(account.created_at, business)}
        </span>
      </div>
    </div>
  );
}

function cashLabel(status: HomeData["cashStatus"]) {
  if (status === "open") return "Caja abierta";
  if (status === "closed") return "Caja cerrada";
  return "Caja sin confirmar";
}

function accountsDetail(count: number | undefined) {
  if (!count) return undefined;
  return `${count} ${count === 1 ? "cuenta abierta" : "cuentas abiertas"}`;
}

function salesPrompt(canOpen: boolean, accountCount: number | undefined) {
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

function SalesPrompt({ canOpen, accountCount }: { canOpen: boolean; accountCount?: number }) {
  const { title, description } = salesPrompt(canOpen, accountCount);
  return (
    <div className="flex min-h-24 min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2.5">
      <div>
        <h3 className="font-serif text-[clamp(23px,2.6vw,35px)] font-normal tracking-[-0.02em]">
          {title}
        </h3>
        <p className="text-[0.8125rem] text-muted-foreground wrap-anywhere">{description}</p>
      </div>
    </div>
  );
}

function AccountPicker({
  accounts,
  account,
  data,
  business,
  onSelect,
}: {
  accounts: NonNullable<HomeData["accounts"]>;
  account: NonNullable<HomeData["accounts"]>[number];
  data: HomeData;
  business: HomeBusiness;
  onSelect: (id: string) => void;
}) {
  return (
    <>
      <div
        className="mt-2 flex flex-wrap gap-x-2.5 gap-y-1 border-b border-border"
        role="group"
        aria-label="Cuentas abiertas"
      >
        {accounts.map(({ id, name }) => (
          <button
            key={id}
            type="button"
            aria-pressed={id === account.id}
            className="min-h-11 rounded-t-md border-b-2 border-transparent px-2 py-1 text-[0.8125rem] font-bold text-muted-foreground wrap-anywhere hover:bg-muted aria-pressed:border-accent-ink aria-pressed:text-foreground"
            onClick={() => onSelect(id)}
          >
            {name}
          </button>
        ))}
      </div>
      <AccountItems key={account.id} account={account} data={data} business={business} />
    </>
  );
}

function previewSource(showsAccount: boolean, cached: HomeData["cached"]) {
  if (!showsAccount) return "";
  return cached ? "Datos guardados en este celular" : "Vista previa de la cuenta";
}

export function SalesPanel({ data, business }: { data: HomeData; business: HomeBusiness }) {
  const [selected, setSelected] = useState<string>();
  const accounts = data.accounts?.slice(0, 6);
  const account = accounts?.find(({ id }) => id === selected) ?? accounts?.[0];
  const canOpen = Boolean(data.cashStatus === "closed" && data.permissions?.["cash.open"]);
  const showsAccount = Boolean(account && !canOpen);
  return (
    <HomeSection
      id="home-sales"
      title="Turno de ventas"
      detail={accountsDetail(data.accounts?.length)}
    >
      <div className="min-w-0 rounded-[15px] border border-border bg-card p-[clamp(13px,2vw,22px)]">
        <div className="flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1">
          <span className="inline-flex items-center gap-1.5 text-[0.8125rem] text-muted-foreground">
            <span
              className={`size-1.5 rounded-full ${data.cashStatus === "open" ? "bg-ok" : "bg-warn"}`}
              aria-hidden="true"
            />
            {cashLabel(data.cashStatus)}
          </span>
          {data.openedAt && (
            <span className="text-[0.8125rem] text-muted-foreground wrap-anywhere">
              Desde {time(data.openedAt, business)}
            </span>
          )}
        </div>
        {account && accounts && !canOpen ? (
          <AccountPicker
            accounts={accounts}
            account={account}
            data={data}
            business={business}
            onSelect={setSelected}
          />
        ) : (
          <SalesPrompt canOpen={canOpen} accountCount={data.accounts?.length} />
        )}
        <div className="flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1 border-t border-border pt-2">
          <span className="text-[0.8125rem] text-muted-foreground wrap-anywhere">
            {previewSource(showsAccount, data.cached)}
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
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,194px),1fr))] gap-2 items-stretch">
        {links.map(({ key, label, href }) => {
          const Icon = operations[key];
          return (
            <article
              key={key}
              className="min-w-0 rounded-[15px] border border-border bg-card flex flex-col items-start px-3 pt-3 pb-0.5"
              data-kind={key}
            >
              <h3 className="flex items-center gap-2 text-[0.9375rem] font-bold">
                <span className="grid size-[34px] flex-none place-items-center rounded-[9px] bg-muted text-accent-ink">
                  <Icon size={18} aria-hidden="true" />
                </span>
                {label}
              </h3>
              <div className="mt-2 min-h-[89px] w-full">
                {key === "mesas" &&
                  (data.tables?.length ? (
                    <>
                      <p className="text-xs text-muted-foreground">
                        <strong className="text-[23px] font-bold tracking-[-0.04em] text-foreground tabular-nums">
                          {occupied.length}
                          <small className="pl-0.5 text-[15px] text-muted-foreground">
                            /{data.tables.length}
                          </small>
                        </strong>{" "}
                        en servicio
                      </p>
                      <p className="text-[0.8125rem] text-muted-foreground wrap-anywhere">
                        {occupied.length
                          ? occupied
                              .slice(0, 4)
                              .map(({ name }) => name)
                              .join(" · ")
                          : "Ninguna mesa en servicio"}
                        {occupied.length > 4 ? ` · ${occupied.length - 4} más` : ""}
                      </p>
                      <p className="text-[0.8125rem] text-muted-foreground wrap-anywhere">
                        {data.tables.length - occupied.length} disponibles
                      </p>
                    </>
                  ) : (
                    <p className="text-[0.8125rem] text-muted-foreground wrap-anywhere">
                      {data.tables
                        ? "Aún no hay mesas."
                        : "No pudimos confirmar el estado de las mesas."}
                    </p>
                  ))}
                {key === "inventario" &&
                  (data.stock?.length ? (
                    <dl className="my-1 grid gap-1 text-[0.8125rem]">
                      {data.stock.map(({ id, name, base_unit, quantity_on_hand }) => (
                        <div key={id} className="flex items-baseline justify-between gap-x-2">
                          <dt className="text-muted-foreground wrap-anywhere">{name}</dt>
                          <dd className="text-end font-bold">
                            {quantity.format(quantity_on_hand)}{" "}
                            {base_unit === "unit" ? "un." : base_unit}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  ) : (
                    <p className="text-[0.8125rem] text-muted-foreground wrap-anywhere">
                      {data.stock
                        ? "Aún no hay artículos activos."
                        : "No hay un resumen de existencias disponible."}
                    </p>
                  ))}
                {key === "gastos" &&
                  (expense ? (
                    <>
                      <p className="text-[0.625rem] font-extrabold tracking-[0.09em] text-muted-foreground uppercase">
                        Último gasto sincronizado
                      </p>
                      <p className="text-xs text-muted-foreground">
                        <strong className="text-[23px] font-bold tracking-[-0.04em] text-foreground tabular-nums">
                          {money(expense.amount_minor_units, business)}
                        </strong>
                      </p>
                      <p className="text-[0.8125rem] text-muted-foreground wrap-anywhere">
                        {expense.description}
                      </p>
                    </>
                  ) : (
                    <p className="text-[0.8125rem] text-muted-foreground wrap-anywhere">
                      {data.expenses
                        ? "Aún no hay gastos sincronizados."
                        : "No hay un resumen de gastos disponible."}
                    </p>
                  ))}
                {data.cached &&
                  ((key === "mesas" && data.tables) || (key === "inventario" && data.stock)) && (
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      Datos guardados en este celular
                    </p>
                  )}
              </div>
              <HomeLink href={href} className="mt-auto">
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
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,194px),1fr))] gap-2 items-start">
          {entries.map((entry) => (
            <details
              key={`${entry.meta}-${entry.id}`}
              className="min-w-0 rounded-[15px] border border-border bg-card group"
            >
              <summary className="grid min-h-11 cursor-pointer list-none grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 rounded-lg p-2 text-[0.8125rem] font-bold hover:bg-muted [&::-webkit-details-marker]:hidden">
                <span className="grid size-[34px] flex-none place-items-center rounded-[9px] bg-muted text-accent-ink">
                  <BookOpenText size={17} aria-hidden="true" />
                </span>
                <span>
                  <small className="block text-[11px] text-muted-foreground">{entry.meta}</small>
                  <strong className="block wrap-anywhere">{entry.title}</strong>
                </span>
                <ChevronDown size={16} aria-hidden="true" className="group-open:rotate-180" />
              </summary>
              <div className="pr-2.5 pb-2.5 pl-[50px] text-[0.8125rem] whitespace-pre-wrap text-muted-foreground">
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
        <p className="text-[0.8125rem] text-muted-foreground wrap-anywhere">
          {data.notes && data.recipes
            ? "Aún no hay apuntes ni recetas."
            : "No hay vistas previas disponibles."}
        </p>
      )}
      <HomeLink href="/notas">Ir a Notas y recetas</HomeLink>
    </HomeSection>
  );
}
