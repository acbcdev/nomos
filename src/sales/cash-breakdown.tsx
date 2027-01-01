import { Fragment, useState } from "react";
import { methodLabel } from "./payment-methods";
import { formatMinorUnits } from "@/business/money";
import { State } from "@/business/page";
import type { CashSummary } from "./sales-model";

const ZERO = 0n;

type BusinessFormat = {
  currency?: string;
  locale: string;
  time_zone?: string;
};

type MovementFilter = "all" | "in" | "out";

const filters: ReadonlyArray<readonly [MovementFilter, string]> = [
  ["all", "Todos"],
  ["in", "Entradas"],
  ["out", "Retiros"],
];

function money(value: bigint, business: BusinessFormat) {
  return business.currency
    ? formatMinorUnits(value, business.currency, business.locale)
    : value.toString();
}

function signedMoney(value: bigint, business: BusinessFormat) {
  if (value === ZERO) return money(ZERO, business);
  return `${value > ZERO ? "+" : "−"}${money(value < ZERO ? -value : value, business)}`;
}

export function summarizeCash(summary: CashSummary, pendingCount = 0) {
  const opening = BigInt(summary.register.opening_amount_minor_units);
  const expected = BigInt(summary.expected_amount_minor_units);
  let movedIn = ZERO;
  let movedOut = ZERO;
  for (const movement of summary.movements) {
    const amount = BigInt(movement.amount_minor_units);
    if (movement.direction === "in") movedIn += amount;
    else movedOut += amount;
  }
  const netSales = expected - opening - movedIn + movedOut;
  const hasLost = summary.participants.some((participant) => participant.status === "lost");
  const unfinished = summary.participants.some(
    (participant) => participant.status !== "lost" && !participant.finished_at,
  );
  const partial =
    pendingCount > 0 || unfinished || summary.time_review_pending || summary.refund_review_pending;
  return { opening, expected, movedIn, movedOut, netSales, hasLost, unfinished, partial };
}

export type PendingCashMovement = {
  id: string;
  direction: "in" | "out";
  amount_minor_units: string;
  reason: string;
  created_at: string;
};

export function CashOverview({
  summary,
  business,
  pendingCount = 0,
  online = true,
  compact = false,
}: {
  summary: CashSummary;
  business: BusinessFormat;
  pendingCount?: number;
  online?: boolean;
  compact?: boolean;
}) {
  const { opening, expected, movedIn, movedOut, netSales, hasLost, partial } = summarizeCash(
    summary,
    pendingCount,
  );
  const statusText = hasLost
    ? "Cierre con revisión · celular perdido"
    : !online
      ? "Total parcial · sin conexión"
      : partial
        ? "Total parcial"
        : "Todos sincronizados";
  const tone = hasLost || !online || partial ? "warn" : "ok";
  const openedLabel = summary.register.opened_at
    ? `Fondo inicial · ${new Intl.DateTimeFormat(business.locale, {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: business.time_zone,
      }).format(new Date(summary.register.opened_at))}`
    : "Fondo inicial";

  return (
    <div className="grid gap-3">
      <div>
        <p className="text-[0.8125rem] text-muted-foreground">Efectivo esperado</p>
        <p
          className={`mt-0.5 font-serif leading-[1.08] font-normal tracking-[-0.02em] tabular-nums ${
            compact ? "text-[2rem]" : "text-[2.5rem]"
          }`}
        >
          {money(expected, business)}
        </p>
        <State tone={tone} className="mt-1">
          {statusText}
        </State>
      </div>
      <dl className="grid grid-cols-[1fr_auto] text-[0.8125rem]">
        <dt className="border-t border-border py-2 text-muted-foreground">{openedLabel}</dt>
        <dd className="border-t border-border py-2 font-medium tabular-nums">
          {money(opening, business)}
        </dd>
        <dt className="border-t border-border py-2 text-muted-foreground">Cobros netos</dt>
        <dd className="border-t border-border py-2 font-medium tabular-nums">
          {signedMoney(netSales, business)}
        </dd>
        <dt className="border-t border-border py-2 text-muted-foreground">Entradas</dt>
        <dd className="border-t border-border py-2 font-medium tabular-nums">
          {signedMoney(movedIn, business)}
        </dd>
        <dt className="border-t border-border py-2 text-muted-foreground">Retiros</dt>
        <dd className="border-t border-border py-2 font-medium tabular-nums">
          {signedMoney(-movedOut, business)}
        </dd>
        {Object.entries(summary.collected_by_method ?? {}).map(([method, amount]) => (
          <Fragment key={method}>
            <dt className="border-t border-border py-2 text-muted-foreground">
              {methodLabel(method)} (fuera de caja)
            </dt>
            <dd className="border-t border-border py-2 font-medium tabular-nums">
              {money(BigInt(amount), business)}
            </dd>
          </Fragment>
        ))}
      </dl>
    </div>
  );
}

export function CashMovementsList({
  movements,
  pendingMovements = [],
  business,
  limit,
  compact = false,
}: {
  movements: CashSummary["movements"];
  pendingMovements?: PendingCashMovement[];
  business: BusinessFormat;
  limit?: number;
  compact?: boolean;
}) {
  const [filter, setFilter] = useState<MovementFilter>("all");
  const [expanded, setExpanded] = useState(false);
  const combined = [
    ...pendingMovements.map((item) => ({
      key: `pending:${item.id}`,
      direction: item.direction,
      amount_minor_units: item.amount_minor_units,
      reason: item.reason,
      at: item.created_at,
      pending: true as const,
      actor: null as string | null,
      device_id: null as string | null,
      permission: null as string | null,
    })),
    ...movements.map((movement, index) => ({
      key: `${movement.created_at}-${index}`,
      direction: movement.direction,
      amount_minor_units: movement.amount_minor_units,
      reason: movement.reason,
      at: movement.recorded_at || movement.created_at,
      pending: false as const,
      actor: movement.actor,
      device_id: movement.device_id,
      permission: movement.permission,
    })),
  ];
  const filtered = combined.filter((movement) => filter === "all" || movement.direction === filter);
  const visible = limit && !expanded ? filtered.slice(0, limit) : filtered;
  const timeFormat = new Intl.DateTimeFormat(business.locale, {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: business.time_zone,
  });

  return (
    <div className="grid gap-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <h3 className="text-[0.9375rem] font-semibold">Movimientos</h3>
          <span className="text-[0.8125rem] text-faint tabular-nums">{filtered.length}</span>
        </div>
        <div
          className="inline-flex rounded-lg border border-border p-0.5"
          role="group"
          aria-label="Filtrar movimientos"
        >
          {filters.map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={filter === id}
              className="min-h-8 rounded-md px-2.5 text-[0.75rem] font-medium text-muted-foreground transition-colors hover:text-foreground aria-pressed:bg-muted aria-pressed:text-foreground"
              onClick={() => setFilter(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {visible.length > 0 ? (
        <ul>
          {visible.map((movement) => {
            const amount = BigInt(movement.amount_minor_units);
            const signed = movement.direction === "in" ? amount : -amount;
            return (
              <li
                key={movement.key}
                className="flex items-baseline justify-between gap-3 border-t border-border py-2 text-[0.8125rem]"
              >
                <span className="min-w-0 wrap-anywhere">
                  <span className="font-medium text-foreground">
                    {movement.direction === "in" ? "Entrada" : "Salida"} · {movement.reason}
                  </span>
                  {movement.pending ? (
                    <State tone="warn" className="mt-0.5 text-[0.75rem]">
                      Sin sincronizar ·{" "}
                      {movement.at ? timeFormat.format(new Date(movement.at)) : ""}
                    </State>
                  ) : (
                    <small className="block text-[0.75rem] text-muted-foreground">
                      {movement.at ? timeFormat.format(new Date(movement.at)) : ""} ·{" "}
                      {movement.actor}
                      {!compact && movement.device_id ? ` · ${movement.device_id}` : ""}
                      {!compact && movement.permission
                        ? ` · Permiso: ${movement.permission === "cash.collect" ? "Cobrar caja" : movement.permission}`
                        : ""}
                    </small>
                  )}
                </span>
                <strong className="shrink-0 font-semibold whitespace-nowrap tabular-nums">
                  {signedMoney(signed, business)}
                </strong>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="border-t border-border pt-2.5 text-[0.8125rem] text-muted-foreground">
          {combined.length ? "Sin movimientos en este filtro." : "Aún no hay movimientos de caja."}
        </p>
      )}
      {limit && filtered.length > limit && (
        <button
          type="button"
          className="w-fit text-[0.8125rem] font-semibold underline decoration-border underline-offset-[3px] hover:decoration-foreground"
          onClick={() => setExpanded((current) => !current)}
        >
          {expanded ? "Ver menos" : `Ver los ${filtered.length} movimientos`}
        </button>
      )}
    </div>
  );
}
