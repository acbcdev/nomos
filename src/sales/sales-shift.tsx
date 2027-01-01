import { useState } from "react";
import { Section, State } from "@/business/page";
import { Button } from "@/components/ui/button";
import { moneyOf } from "./drafts";
import { methodLabel } from "./payment-methods";
import { summarizeCash, type SalesContext } from "./sales-model";
import type { SalesState } from "./use-sales";

const shown = 4;

/** What the open shift has charged, and the receipt of each sale. */
export function SalesShift({
  sales,
  ctx,
  onReceipt,
}: {
  sales: SalesState;
  ctx: SalesContext;
  onReceipt: (accountId: string) => void;
}) {
  const [all, setAll] = useState(false);
  const [today] = useState(() => new Date().toDateString());
  const { business } = ctx;
  const money = moneyOf(ctx);
  const receipts = sales.paidAccounts.flatMap(({ id }) => sales.receipts[id] ?? []);
  if (!receipts.length && !sales.cashSummary) return null;
  const summary = sales.cashSummary;
  const figures = summary
    ? ([
        ["Efectivo", summarizeCash(summary).netSales],
        ...Object.entries(summary.collected_by_method ?? {}).map(
          ([method, amount]) => [methodLabel(method), BigInt(amount)] as const,
        ),
      ] as const)
    : [];
  const when = (iso: string) => {
    const date = new Date(iso);
    return new Intl.DateTimeFormat(business.locale, {
      ...(date.toDateString() !== today && { day: "numeric", month: "short" }),
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).format(date);
  };
  return (
    <Section id="sales-shift" title="Cobrado">
      {figures.length > 0 && (
        <dl className="mb-4 flex flex-wrap gap-x-8 gap-y-2" aria-label="Cobrado en el turno">
          {figures.map(([label, amount]) => (
            <div key={label}>
              <dt className="text-[0.8125rem] text-muted-foreground">{label}</dt>
              <dd className="font-semibold tabular-nums">{money(amount)}</dd>
            </div>
          ))}
        </dl>
      )}
      <ul>
        {(all ? receipts : receipts.slice(0, shown)).map((receipt) => (
          <li key={receipt.payment.id} className="border-t border-border">
            <button
              type="button"
              className="grid min-h-12 w-full grid-cols-[auto_minmax(0,1fr)_auto] items-baseline gap-x-3 rounded-md px-1 py-2 text-left hover:bg-muted"
              onClick={() => onReceipt(receipt.account.id)}
            >
              <span className="text-[0.8125rem] text-muted-foreground tabular-nums">
                {when(receipt.paidAt)}
              </span>
              <span className="min-w-0">
                <span className="block truncate">
                  {receipt.items
                    .map(
                      (item) => `${item.quantity ? `${item.quantity} ` : ""}${item.product_name}`,
                    )
                    .join(", ") || receipt.account.name}
                </span>
                <small className="text-xs text-muted-foreground">
                  {[
                    sales.tables.find((table) => table.id === receipt.account.table_id)?.name ??
                      receipt.account.name,
                    methodLabel(receipt.payment.method ?? "efectivo"),
                  ].join(" · ")}
                  {receipt.syncStatus === "pending" && (
                    <State tone="warn" className="ml-2 text-xs">
                      Por sincronizar
                    </State>
                  )}
                </small>
              </span>
              <span className="tabular-nums">
                {money(BigInt(receipt.payment.total_minor_units))}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {!receipts.length && (
        <p className="text-[0.8125rem] text-muted-foreground">Aún no hay cobros en este turno.</p>
      )}
      {receipts.length > shown && (
        <Button variant="link" className="px-1" onClick={() => setAll(!all)}>
          {all ? "Ver menos" : `Ver los ${receipts.length} últimos`}
        </Button>
      )}
    </Section>
  );
}
