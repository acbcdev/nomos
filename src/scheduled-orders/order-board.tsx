import { useState } from "react";
import { ChevronDown, Plus } from "lucide-react";
import type { BackendClient, Product } from "@/business/business-types";
import { Section } from "@/business/page";
import { Button } from "@/components/ui/button";
import { CashKeypadDialog } from "@/sales/cash-keypad";
import { cashOnly, type PaymentSettings } from "@/sales/payment-methods";
import { OrderBuilder, type OrderDraft } from "./order-builder";
import {
  away,
  businessNow,
  code,
  dayLabel,
  frequentProductIds,
  money,
  owed,
  prepByDay,
  when,
  type OrderBusiness,
  type ScheduledOrder,
} from "./order-model";

const muted = "text-[0.8125rem] text-muted-foreground wrap-anywhere";
const eyebrow = "text-[0.8125rem] text-muted-foreground";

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
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const { date: today, time } = businessNow(now, business.time_zone);
  const pending = orders.filter(({ status }) => status === "pending");
  const delivered = orders.filter(({ status }) => status === "delivered");
  // Cash needs the register open; other methods only need the permission to charge.
  const collects = canCollect && (cashOpen || payment.methods.length > 0);
  const blocked = !online || working;

  async function run(
    write: () => PromiseLike<{ data: unknown; error: { message: string } | null }>,
    done: (data: unknown) => string,
  ) {
    setWorking(true);
    setError("");
    setMessage("");
    try {
      const result = await write();
      if (result.error) {
        setError(result.error.message);
        return false;
      }
      setMessage(done(result.data));
      onRefresh();
      return true;
    } catch {
      setError("No se pudo guardar. Revisa la conexión.");
      return false;
    } finally {
      setWorking(false);
    }
  }

  async function create(draft: OrderDraft) {
    const saved = await run(
      () =>
        client.rpc("create_business_scheduled_order", {
          p_operation_id: crypto.randomUUID(),
          p_business_id: business.id,
          p_device_id: deviceId,
          p_actor_id: actorId,
          p_customer_name: draft.customerName,
          p_customer_phone: draft.customerPhone,
          p_due_date: draft.dueDate,
          p_due_time: draft.dueTime,
          p_items: draft.items,
          p_advance: draft.advanceMinor,
          p_cash_operation_id: crypto.randomUUID(),
          p_note: draft.note,
          p_method: draft.method,
        }),
      (data) => `${code((data as { number: number }).number)} guardado`,
    );
    if (saved) setCreating(false);
  }

  async function deliver(order: ScheduledOrder, method = "efectivo") {
    const balance = owed(order);
    const saved = await run(
      () =>
        client.rpc("deliver_business_scheduled_order", {
          p_operation_id: crypto.randomUUID(),
          p_business_id: business.id,
          p_order_id: order.id,
          p_device_id: deviceId,
          p_actor_id: actorId,
          p_cash_operation_id: crypto.randomUUID(),
          p_method: method,
        }),
      () =>
        `${code(order.number)} entregado${balance ? ` · saldo ${money(balance, business)} cobrado` : ""}`,
    );
    if (saved) setOpen(null);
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
            methods={payment.methods.filter(() => canCollect)}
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
            count={`${pending.length} ${pending.length === 1 ? "programado" : "programados"}`}
            action={
              <Button type="button" onClick={() => setCreating(true)}>
                <Plus aria-hidden="true" /> Nuevo encargo
              </Button>
            }
          >
            <ul>
              {pending.map((order) => {
                const expanded = open === order.id;
                const balance = owed(order);
                return (
                  <li key={order.id} className="border-t border-border">
                    <button
                      type="button"
                      aria-expanded={expanded}
                      onClick={() => setOpen(expanded ? null : order.id)}
                      className="grid w-full grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 rounded-md px-2 py-3 text-left hover:bg-muted"
                    >
                      <span className="min-w-0 wrap-anywhere">
                        <b className="block text-[0.8125rem] font-semibold">
                          {when(order, business.locale)}
                        </b>
                        {order.items
                          .map(({ quantity, name }) => `${quantity} × ${name}`)
                          .join(", ")}
                        <small className={`block ${muted}`}>
                          {order.customer_name} · {code(order.number)}
                        </small>
                      </span>
                      <span className="text-right tabular-nums">
                        {money(BigInt(order.total_minor_units), business)}
                        <small className={`block ${muted}`}>
                          {balance ? `Saldo ${money(balance, business)}` : "Pagado"}
                        </small>
                      </span>
                      <ChevronDown
                        size={16}
                        aria-hidden="true"
                        className={`text-faint transition-transform ${expanded ? "rotate-180" : ""}`}
                      />
                    </button>
                    {expanded && (
                      <Detail
                        order={order}
                        business={business}
                        today={today}
                        collects={collects}
                        blocked={blocked}
                        onDeliver={() => (balance ? setPaying(order) : void deliver(order))}
                      />
                    )}
                  </li>
                );
              })}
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
                    <span className="tabular-nums">
                      {money(BigInt(order.total_minor_units), business)}
                    </span>
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </div>
        <Summary orders={pending} business={business} today={today} />
      </div>
      {feedback}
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

function Detail({
  order,
  business,
  today,
  collects,
  blocked,
  onDeliver,
}: {
  order: ScheduledOrder;
  business: OrderBusiness;
  today: string;
  collects: boolean;
  blocked: boolean;
  onDeliver: () => void;
}) {
  const balance = owed(order);
  const amounts = [
    ["Total", money(BigInt(order.total_minor_units), business)],
    ["Anticipo recibido", money(BigInt(order.advance_minor_units), business)],
    ["Saldo por cobrar", money(balance, business)],
  ];
  return (
    <div role="region" aria-label={`Encargo ${code(order.number)}`} className="px-2 pb-4">
      <p className={eyebrow}>
        {code(order.number)} · Por entregar {away(today, order.due_date)}
      </p>
      <h3 className="mt-1 font-serif text-[1.625rem] leading-tight font-normal wrap-anywhere">
        {order.customer_name}
      </h3>
      <p className={muted}>
        {when(order, business.locale)}
        {order.customer_phone && ` · ${order.customer_phone}`}
      </p>
      <ul className="mt-3 text-[0.8125rem]">
        {order.items.map((item) => (
          <li
            key={item.product_id}
            className="flex justify-between gap-3 border-t border-border py-2"
          >
            <span>
              {item.quantity} × {item.name}
            </span>
            <span className="tabular-nums">
              {money(BigInt(item.unit_price_minor_units) * BigInt(item.quantity), business)}
            </span>
          </li>
        ))}
      </ul>
      <dl className="border-t border-border pt-2 text-[0.875rem]">
        {amounts.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-3 py-0.5">
            <dt>{label}</dt>
            <dd className="tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {order.note && <p className="mt-2 text-[0.875rem] wrap-anywhere">{order.note}</p>}
      <Button
        type="button"
        className="mt-3"
        disabled={blocked || (balance > 0n && !collects)}
        onClick={onDeliver}
      >
        {balance ? `Entregar y cobrar ${money(balance, business)}` : "Entregar"}
      </Button>
      {balance > 0n && !collects && (
        <p className={`mt-1 ${muted}`}>
          Abre la caja para cobrar el saldo. Hace falta el permiso «Cobrar en efectivo».
        </p>
      )}
    </div>
  );
}

function Summary({
  orders,
  business,
  today,
}: {
  orders: ScheduledOrder[];
  business: OrderBusiness;
  today: string;
}) {
  const [next] = orders;
  const balance = orders.reduce((sum, order) => sum + owed(order), 0n);
  const advances = orders.reduce((sum, order) => sum + BigInt(order.advance_minor_units), 0n);
  return (
    <aside
      aria-label="Resumen de encargos"
      className="min-w-0 content-start self-start rounded-lg border border-border bg-card p-5"
    >
      {next ? (
        <div className="grid gap-5">
          <div>
            <p className={eyebrow}>Próxima entrega</p>
            <p className="mt-1 font-serif text-[1.375rem]">{when(next, business.locale)}</p>
            <p className={muted}>
              {away(today, next.due_date)} · {next.customer_name}
            </p>
          </div>
          <div>
            <p className={eyebrow}>Saldo por cobrar</p>
            <p className="mt-1 font-serif text-[1.375rem] tabular-nums">
              {money(balance, business)}
            </p>
            <p className={muted}>
              En {orders.length} {orders.length === 1 ? "encargo" : "encargos"} · anticipos
              recibidos {money(advances, business)}
            </p>
          </div>
          <div>
            <p className={eyebrow}>Por preparar</p>
            {prepByDay(orders).map(({ date, items }) => (
              <div key={date} className="mt-2">
                <p className="text-[0.8125rem] font-semibold">{dayLabel(date, business.locale)}</p>
                <ul className="text-[0.8125rem]">
                  {items.slice(0, 4).map(([name, quantity]) => (
                    <li
                      key={name}
                      className="flex justify-between gap-3 border-t border-border py-1.5"
                    >
                      <span>{name}</span>
                      <span className="tabular-nums">{quantity}</span>
                    </li>
                  ))}
                  {items.length > 4 && <li className={muted}>y {items.length - 4} más</li>}
                </ul>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <>
          <p className={eyebrow}>Sin encargos</p>
          <p className={`mt-1 ${muted}`}>
            Usa «Nuevo encargo» para armar un pedido que se entrega otro día.
          </p>
        </>
      )}
    </aside>
  );
}
