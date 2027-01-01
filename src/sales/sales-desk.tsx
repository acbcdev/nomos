import { useRef, useState } from "react";
import { State } from "@/business/page";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ChargeDialog } from "./charge-dialog";
import { DirectTicket } from "./direct-ticket";
import { moneyOf } from "./drafts";
import { panel, PanelHead } from "./panel";
import { CashDialog, OpenCash } from "./sales-cash";
import { SalesFloor, TablePicker } from "./sales-floor";
import { ZERO, type Account, type Receipt, type SalesContext } from "./sales-model";
import { SalesPending } from "./sales-pending";
import { SalesQueue } from "./sales-queue";
import { ReceiptCorrections, SalesReceipt } from "./sales-receipt";
import { SalesShift } from "./sales-shift";
import { TablePanel } from "./table-panel";
import { describeSalesTables, noTable, tableAttention } from "./table-views";
import type { ItemDraft } from "./sale-lines";
import type { SalesState } from "./use-sales";

/** What the side column shows: a place by its id, a ticket, or the queue when empty. */
type Side = { at: "queue" } | { at: "ticket" } | { at: "place"; id: string };

/**
 * The whole shift on one screen: the floor and what it charged on the left; on the right, one
 * thing at a time, starting with what needs attention.
 */
export function SalesDesk({ sales, ctx }: { sales: SalesState; ctx: SalesContext }) {
  const { business } = ctx;
  const { accounts, accountId, cash, cashSummary, charged, pedidosEnabled, receipt } = sales;
  const hasFloor = business.enabled_modules.includes("mesas");
  const [side, setSide] = useState<Side>({ at: "queue" });
  const [ticket, setTicket] = useState<ItemDraft[]>([]);
  const [charging, setCharging] = useState(false);
  const [cashOpen, setCashOpen] = useState(false);
  const column = useRef<HTMLElement>(null);
  const canOperate = Boolean(cash && pedidosEnabled);

  const places = describeSalesTables(
    [...sales.tables, { id: noTable, name: "Sin mesa", status: "occupied" }],
    accounts.map((account) => (account.table_id ? account : { ...account, table_id: noTable })),
    sales.itemsByAccount,
    { counter: business.counter_payment_timing, takeout: business.takeout_payment_timing },
  );
  const floor = places.filter((place) => place.id !== noTable);
  const outside = places.find((place) => place.id === noTable)!;
  const place = side.at === "place" ? places.find((entry) => entry.id === side.id) : undefined;
  const chargingAccount = charging ? accounts.find((entry) => entry.id === accountId) : undefined;
  const chargingTotal = sales.items.reduce(
    (sum, line) => sum + BigInt(line.line_total_minor_units),
    ZERO,
  );

  function show(next: Side) {
    setSide(next);
    // On a phone the column is below the floor.
    requestAnimationFrame(() => {
      if (!window.matchMedia("(min-width: 900px)").matches)
        column.current?.scrollIntoView({ block: "start" });
    });
  }
  function pick(id: string) {
    if (side.at === "place" && side.id === id) return close();
    const accountsHere = places.find((entry) => entry.id === id)?.accounts ?? [];
    const next = accountsHere.toSorted(
      (a, b) => tableAttention[a.attention].priority - tableAttention[b.attention].priority,
    )[0];
    sales.selectSalesAccount(next?.id ?? "");
    show({ at: "place", id });
  }
  function open(account: Account) {
    sales.selectSalesAccount(account.id);
    show({ at: "place", id: account.table_id ?? noTable });
  }
  function close() {
    sales.selectSalesAccount("");
    setSide({ at: "queue" });
  }
  function charge(account: Account) {
    sales.selectSalesAccount(account.id);
    setCharging(true);
  }

  const queue = (
    <SalesQueue sales={sales} ctx={ctx} canOperate={canOperate} onOpen={open} onCharge={charge} />
  );
  const directTicket = (onClose?: () => void) => (
    <DirectTicket sales={sales} ctx={ctx} draft={ticket} onDraft={setTicket} onClose={onClose} />
  );

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto font-serif text-[2.375rem] leading-[1.05] font-normal tracking-[-0.02em]">
          {hasFloor ? "Mesas" : "Ventas"}
        </h1>
        {cash && cashSummary && (
          <Button variant="outline" className="tabular-nums" onClick={() => setCashOpen(true)}>
            Caja · {moneyOf(ctx)(BigInt(cashSummary.expected_amount_minor_units))}
          </Button>
        )}
        {hasFloor && (
          <Button
            disabled={!canOperate || !ctx.can("payments.write")}
            onClick={() => {
              sales.selectSalesAccount("");
              show({ at: "ticket" });
            }}
          >
            Venta directa
          </Button>
        )}
      </div>
      {!pedidosEnabled && (
        <Alert data-tone="error">
          <AlertTitle>Pedidos desactivado</AlertTitle>
          <AlertDescription>
            El historial permanece disponible para consulta. Las ventas, cobros y movimientos nuevos
            están bloqueados.
          </AlertDescription>
        </Alert>
      )}
      <div
        className={`grid items-start gap-6 ${hasFloor ? "min-[900px]:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]" : "min-[900px]:grid-cols-2"}`}
      >
        <div className="contents min-[900px]:grid min-[900px]:gap-8">
          <div className="order-1 grid min-w-0 gap-3">
            <SalesPending ctx={ctx} sales={sales} />
            {!hasFloor ? (
              canOperate && ctx.can("payments.write") ? (
                directTicket()
              ) : null
            ) : floor.length ? (
              <SalesFloor
                tables={floor}
                shapes={business.floor_areas}
                selectedId={place?.id ?? ""}
                onSelect={pick}
              />
            ) : (
              <p className="rounded-lg border border-dashed border-border p-4 text-muted-foreground">
                Aún no hay mesas.{" "}
                {ctx.can("tables.write") && (
                  <a
                    className="font-semibold text-foreground underline underline-offset-[3px]"
                    href="/configuracion#business-tables"
                  >
                    Arma el plano
                  </a>
                )}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                variant="outline"
                aria-pressed={place?.id === noTable}
                className="aria-pressed:bg-muted"
                disabled={!canOperate && !outside.accounts.length}
                onClick={() => pick(noTable)}
              >
                Para llevar
                {outside.accounts.length > 0 && ` · ${outside.accounts.length}`}
              </Button>
              {hasFloor && floor.length > 0 && ctx.can("tables.write") && (
                <a
                  className="inline-flex min-h-11 items-center text-[0.8125rem] font-semibold underline decoration-border underline-offset-[3px] hover:decoration-foreground"
                  href="/configuracion#business-tables"
                >
                  Editar plano
                </a>
              )}
            </div>
          </div>
          <div className="order-3 min-w-0">
            <SalesShift sales={sales} ctx={ctx} onReceipt={sales.loadReceipt} />
          </div>
        </div>
        <aside
          ref={column}
          aria-label="Atención"
          className="order-2 grid min-w-0 scroll-mt-16 gap-3 min-[900px]:sticky min-[900px]:top-[4.5rem] min-[900px]:flex min-[900px]:max-h-[calc(100dvh-11.5rem)] min-[900px]:flex-col"
        >
          {place && place.id !== noTable && (
            <TablePicker tables={floor} selectedId={place.id} onSelect={pick} />
          )}
          {charged && (
            <ChargedCard
              ctx={ctx}
              receipt={charged}
              onReceipt={() => sales.loadReceipt(charged.account.id)}
              onDone={close}
            />
          )}
          {!cash && ctx.can("cash_registers.write") && <OpenCash ctx={ctx} />}
          {place
            ? // After a charge the table is free again: what matters is the change.
              !(charged && !place.accounts.length) && (
                <TablePanel
                  key={place.id}
                  sales={sales}
                  ctx={ctx}
                  table={place}
                  canOperate={canOperate}
                  onCharge={() => setCharging(true)}
                  onClose={close}
                />
              )
            : side.at === "ticket" && canOperate
              ? directTicket(() => {
                  setTicket([]);
                  close();
                })
              : queue}
        </aside>
      </div>
      {chargingAccount && chargingAccount.status === "open" && chargingTotal > ZERO && (
        <ChargeDialog
          key={chargingAccount.id}
          ctx={ctx}
          title={`Cobrar ${[floor.find((entry) => entry.id === chargingAccount.table_id)?.name, chargingAccount.name].filter(Boolean).join(" · ")}`}
          total={chargingTotal}
          exact={sales.cashEntryMode === "exact"}
          payment={sales.payment}
          onPay={sales.pay}
          onClose={() => setCharging(false)}
        />
      )}
      {cashOpen && cash && cashSummary && (
        <CashDialog
          ctx={ctx}
          cash={cash}
          cashSummary={cashSummary}
          pendingSalesCount={sales.pendingSalesCount}
          onClose={() => setCashOpen(false)}
        />
      )}
      {receipt && (
        <Dialog open onOpenChange={(next) => !next && sales.loadReceipt("")}>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader className="sr-only">
              <DialogTitle>Recibo de {receipt.account.name}</DialogTitle>
              <DialogDescription>Detalle del cobro y sus correcciones.</DialogDescription>
            </DialogHeader>
            <SalesReceipt
              ctx={ctx}
              receipt={receipt}
              onLinkAccount={
                canOperate
                  ? () => {
                      show({ at: "place", id: receipt.account.table_id ?? noTable });
                      void sales.continueFromReceipt();
                    }
                  : undefined
              }
            />
            {ctx.can("payments.write") && (
              <details className="border-t border-border pt-3">
                <summary className="min-h-11 cursor-pointer content-center font-semibold">
                  Corregir o devolver
                </summary>
                <ReceiptCorrections ctx={ctx} receipt={receipt} cash={cash} />
              </details>
            )}
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}

/** Right after charging: the change to hand over, until the next thing is touched. */
function ChargedCard({
  ctx,
  receipt,
  onReceipt,
  onDone,
}: {
  ctx: SalesContext;
  receipt: Receipt;
  onReceipt: () => void;
  onDone: () => void;
}) {
  const money = moneyOf(ctx);
  const change = BigInt(receipt.payment.change_minor_units);
  return (
    <section className={`${panel} flex-none`} role="status" aria-label="Cobro registrado">
      <PanelHead title={change > ZERO ? `Cambio ${money(change)}` : "Cobrado"}>
        <State tone="ok">{money(BigInt(receipt.payment.total_minor_units))}</State>
      </PanelHead>
      <div className="grid grid-cols-[auto_1fr] gap-2">
        <Button variant="outline" onClick={onReceipt}>
          Ver recibo
        </Button>
        <Button onClick={onDone}>Listo</Button>
      </div>
    </section>
  );
}
