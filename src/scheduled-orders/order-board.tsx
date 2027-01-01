import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { currencyScale, decimalSeparator, parseMinorUnits } from "@/business/money";
import { Section } from "@/business/page";
import { RejectedOperations } from "@/business/rejected-operations";
import { Button } from "@/components/ui/button";
import { CashKeypadDialog } from "@/sales/cash-keypad";
import { cashOnly, methodLabel } from "@/sales/payment-methods";
import type { ActionResult } from "@/sync/keep";
import type { OrderActions, OrderCharge } from "./order-actions";
import { OrderBuilder } from "./order-builder";
import {
  businessNow,
  code,
  frequentProductIds,
  money,
  owed,
  type ScheduledOrder,
} from "./order-model";
import { OrderReceipt } from "./order-receipt";
import { muted } from "./order-styles";
import { OrderSummary } from "./order-summary";
import type { OrdersView } from "./orders-view";
import { PendingOrder } from "./pending-order";
import type { OrderDraft } from "./use-order-draft";

export function OrderBoard({
  view,
  actions,
  online,
  now,
  onDiscard,
}: {
  view: OrdersView;
  actions: OrderActions;
  online: boolean;
  now: Date;
  onDiscard: (id: string) => void;
}) {
  const { business, products, orders, rejected } = view;
  // Inicio links straight to the form.
  const [creating, setCreating] = useState(() => window.location.hash === "#nuevo");
  const [open, setOpen] = useState<string | null>(null);
  const [paying, setPaying] = useState<ScheduledOrder | null>(null);
  const [receipt, setReceipt] = useState<{
    order: ScheduledOrder;
    method: string;
    receivedMinor: bigint;
  } | null>(null);
  const [working, setWorking] = useState(false);
  const [result, setResult] = useState<ActionResult | null>(null);
  useEffect(() => {
    if (!result?.ok) return;
    const timer = setTimeout(() => setResult(null), 4000);
    return () => clearTimeout(timer);
  }, [result]);
  const { date: today, time } = businessNow(now, business.time_zone);
  const pending = orders.filter(({ status }) => status === "pending");
  const delivered = orders.filter(
    ({ delivered_at }) =>
      delivered_at && businessNow(new Date(delivered_at), business.time_zone).date === today,
  );
  const collects = view.canCollect && Boolean(view.registerId);
  // Other methods are confirmed against the bank, so they need the connection.
  const payment = online ? view.payment : cashOnly;

  async function run(task: () => Promise<ActionResult>) {
    setWorking(true);
    const done = await task();
    setResult(done);
    setWorking(false);
    return done.ok;
  }

  function closeForm() {
    setCreating(false);
    if (window.location.hash === "#nuevo")
      window.history.replaceState(null, "", window.location.pathname);
  }

  async function create(draft: OrderDraft) {
    if (!(await run(() => actions.create(draft)))) return;
    closeForm();
    // On a phone the form ends far below where the list starts.
    document.documentElement.scrollTop = 0;
  }

  async function deliver(
    order: ScheduledOrder,
    charge: OrderCharge = { method: "efectivo", receivedMinor: 0n },
  ) {
    if (!(await run(() => actions.deliver(order, charge)))) return;
    setOpen(null);
    if (owed(order)) setReceipt({ order, ...charge });
  }

  // Over the page, where the thumb is: on a phone the end of the list is out of sight.
  const feedback = (
    <div className="pointer-events-none fixed inset-x-4 bottom-20 z-40 grid justify-items-center">
      <p
        role={result?.ok === false ? "alert" : "status"}
        className="max-w-md rounded-lg bg-foreground px-4 py-2 text-[0.875rem] text-background shadow-lg empty:hidden"
      >
        {result?.message}
      </p>
    </div>
  );

  if (creating)
    return (
      <>
        <div className="grid gap-x-12 gap-y-8 min-[1024px]:grid-cols-[minmax(0,1fr)_22rem]">
          <OrderBuilder
            business={business}
            products={products}
            frequent={frequentProductIds(orders)}
            today={today}
            time={time}
            canTakeAdvance={collects}
            methods={collects ? payment.methods : []}
            blocked={working}
            onSave={(draft) => void create(draft)}
            onCancel={closeForm}
          />
        </div>
        {feedback}
      </>
    );

  return (
    <>
      <RejectedOperations label="Encargos por resolver" rejected={rejected} onDiscard={onDiscard} />
      <div className="grid gap-x-12 gap-y-8 min-[1024px]:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0">
          <Section
            id="orders-pending"
            title="Por entregar"
            count={`${pending.length} ${pending.length === 1 ? "encargo" : "encargos"}`}
            action={
              <Button type="button" onClick={() => setCreating(true)}>
                <Plus aria-hidden="true" /> Nuevo encargo
              </Button>
            }
          >
            <ul>
              {pending.map((order) => (
                <PendingOrder
                  key={order.id}
                  order={order}
                  business={business}
                  today={today}
                  expanded={open === order.id}
                  collects={collects}
                  blocked={working}
                  onToggle={() => setOpen(open === order.id ? null : order.id)}
                  onDeliver={() => (owed(order) ? setPaying(order) : void deliver(order))}
                />
              ))}
            </ul>
            {!pending.length && <p className={muted}>No hay encargos por entregar.</p>}
          </Section>
          {delivered.length > 0 && (
            <Section
              id="orders-delivered"
              title="Entregados hoy"
              count={delivered.length}
              className="mt-12"
            >
              <ul>
                {delivered.map((order) => (
                  <li
                    key={order.id}
                    className="flex justify-between gap-3 border-t border-border py-2.5"
                  >
                    <span>
                      {order.customer_name}
                      <small className={`block ${muted}`}>{code(order.number)}</small>
                    </span>
                    <span className="text-right tabular-nums">
                      {money(BigInt(order.total_minor_units), business)}
                      <small className={`block ${muted}`}>
                        Pagado
                        {order.methods.length > 0 &&
                          ` · ${order.methods.map(methodLabel).join(", ")}`}
                      </small>
                    </span>
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </div>
        <OrderSummary orders={pending} business={business} today={today} />
      </div>
      {feedback}
      {receipt && (
        <OrderReceipt {...receipt} business={business} onClose={() => setReceipt(null)} />
      )}
      {paying && (
        <CashKeypadDialog
          open
          onOpenChange={(next) => !next && setPaying(null)}
          mode="collect"
          title={`${paying.customer_name} · saldo`}
          referenceLabel="Saldo por cobrar"
          referenceMinor={owed(paying)}
          currency={business.currency}
          locale={business.locale}
          initialValue=""
          onConfirm={(value) => {
            setPaying(null);
            const received = parseMinorUnits(
              value,
              currencyScale(business.currency, business.locale),
              decimalSeparator(business.locale),
            );
            return deliver(paying, {
              method: "efectivo",
              // A business that charges the exact amount does not record any change.
              receivedMinor: view.exactCash ? owed(paying) : (received ?? owed(paying)),
            });
          }}
          payment={payment}
          onConfirmMethod={(method, reference) => {
            setPaying(null);
            return deliver(paying, { method, reference, receivedMinor: owed(paying) });
          }}
        />
      )}
    </>
  );
}
