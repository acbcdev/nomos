import { useState } from "react";
import { Plus } from "lucide-react";
import type { BackendClient, Product } from "@/business/business-types";
import { Section } from "@/business/page";
import { Button } from "@/components/ui/button";
import { CashKeypadDialog } from "@/sales/cash-keypad";
import { cashOnly, methodLabel, type PaymentSettings } from "@/sales/payment-methods";
import { OrderBuilder } from "./order-builder";
import {
  businessNow,
  code,
  frequentProductIds,
  money,
  owed,
  type OrderBusiness,
  type ScheduledOrder,
} from "./order-model";
import { OrderReceipt } from "./order-receipt";
import { muted } from "./order-styles";
import { OrderSummary } from "./order-summary";
import { PendingOrder } from "./pending-order";
import type { OrderDraft } from "./use-order-draft";
import { useOrderWrites } from "./use-order-writes";

export function OrderBoard({
  client,
  business,
  products,
  orders,
  cashOpen,
  canCollect,
  actorId,
  deviceId,
  online,
  now,
  onRefresh,
  payment = cashOnly,
}: {
  client: BackendClient;
  business: OrderBusiness;
  products: Product[];
  orders: ScheduledOrder[];
  cashOpen: boolean;
  canCollect: boolean;
  actorId: string;
  deviceId: string;
  online: boolean;
  now: Date;
  onRefresh: () => void;
  payment?: PaymentSettings;
}) {
  const [creating, setCreating] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [paying, setPaying] = useState<ScheduledOrder | null>(null);
  const [receipt, setReceipt] = useState<{ order: ScheduledOrder; method: string } | null>(null);
  const writes = useOrderWrites({ client, business, actorId, deviceId, onRefresh });
  const { working, message, error } = writes;
  const { date: today, time } = businessNow(now, business.time_zone);
  const pending = orders.filter(({ status }) => status === "pending");
  const delivered = orders.filter(({ status }) => status === "delivered");
  // Cash needs the register open; other methods only need the permission to charge.
  const collects = canCollect && (cashOpen || payment.methods.length > 0);
  const blocked = !online || working;

  async function create(draft: OrderDraft) {
    if (await writes.create(draft)) setCreating(false);
  }

  async function deliver(order: ScheduledOrder, method = "efectivo") {
    if (!(await writes.deliver(order, method))) return;
    setOpen(null);
    if (owed(order)) setReceipt({ order, method });
  }

  const feedback = (
    <>
      <p role="status" className="mt-3 text-[0.8125rem]">
        {message}
      </p>
      {!online && <p className={muted}>Los encargos necesitan conexión para guardarse.</p>}
      {error && (
        <p role="alert" className="text-[0.8125rem] text-destructive">
          {error}
        </p>
      )}
    </>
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
            methods={canCollect ? payment.methods : []}
            cashOpen={cashOpen}
            blocked={blocked}
            onSave={(draft) => void create(draft)}
            onCancel={() => setCreating(false)}
          />
        </div>
        {feedback}
      </>
    );

  return (
    <>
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
                  blocked={blocked}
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
                        {order.balance_method
                          ? `Saldo ${money(owed(order), business)} · ${methodLabel(order.balance_method)}`
                          : "Sin saldo por cobrar"}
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
          onConfirm={() => {
            setPaying(null);
            void deliver(paying);
          }}
          payment={payment}
          onConfirmMethod={(method) => {
            setPaying(null);
            void deliver(paying, method);
          }}
        />
      )}
    </>
  );
}
