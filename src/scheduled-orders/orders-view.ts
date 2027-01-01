import type { Product } from "@/business/business-types";
import type { Row } from "@/backend/schema";
import type { OtherMethod, PaymentSettings } from "@/sales/payment-methods";
import type { Operations, PendingOperation } from "@/sync/outbox";
import type { BusinessCopy } from "@/sync/read-business";
import type { ScheduledOrder } from "./order-model";

type Line = { product_id: string; name: string; quantity: number; price: number };
type Payment = Pick<Row<"payments">, "id" | "order_id" | "amount" | "method"> & { at: string };

const dataOf = <Type extends keyof Operations>(operation: PendingOperation) =>
  operation.data as Operations[Type];

/** Every order, with what this member has not synced yet: pending by delivery, then delivered. */
export function ordersFrom(copy: BusinessCopy, pending: PendingOperation[]): ScheduledOrder[] {
  const recordedAt = new Map(copy.operations.map(({ id, recorded_at }) => [id, recorded_at]));
  const deliveredAt = new Map<unknown, string>();
  for (const { type, data, recorded_at } of copy.operations)
    if (type === "order.deliver")
      deliveredAt.set((data as Operations["order.deliver"]).order_id, recorded_at);

  const orders = copy.orders.map((order) => ({ ...order, number: order.number as number | null }));
  const payments: Payment[] = copy.payments
    .filter(({ order_id, status }) => order_id && status !== "duplicate")
    .map((entry) => ({ ...entry, at: recordedAt.get(entry.operation_id) ?? "" }));

  for (const operation of pending) {
    const { id, type, recordedAt: at, error } = operation;
    if (error) continue;
    if (type === "order.create" && !orders.some((order) => order.id === id)) {
      const data = dataOf<"order.create">(operation);
      const lines = data.products.map((line) => {
        const product = copy.products.find((entry) => entry.id === line.product_id);
        return {
          ...line,
          name: line.name ?? product?.name ?? "",
          price: line.price ?? product?.price ?? 0,
        };
      });
      orders.push({
        id,
        business_id: copy.id,
        operation_id: id,
        number: null,
        customer_name: data.customer_name,
        phone: data.phone ?? "",
        due_date: data.due_date,
        due_time: data.due_time,
        note: data.note ?? "",
        products: lines,
        total: lines.reduce((sum, { price, quantity }) => sum + price * quantity, 0),
        status: "pending",
      });
    }
    if (type === "payment.create" && !payments.some((entry) => entry.id === id)) {
      const data = dataOf<"payment.create">(operation);
      if ("order_id" in data)
        payments.push({
          id,
          order_id: data.order_id,
          amount: data.amount,
          method: data.method,
          at,
        });
    }
    if (type === "order.deliver") deliveredAt.set(dataOf<"order.deliver">(operation).order_id, at);
  }

  return orders
    .map((order): ScheduledOrder => {
      const paid = payments
        .filter((entry) => entry.order_id === order.id)
        .toSorted((a, b) => a.at.localeCompare(b.at));
      const refunded = copy.refunds
        .filter(
          (entry) => entry.status !== "duplicate" && paid.some(({ id }) => id === entry.payment_id),
        )
        .reduce((sum, { amount }) => sum + amount, 0);
      const delivered = order.status === "delivered" || deliveredAt.has(order.id);
      return {
        id: order.id,
        number: order.number,
        customer_name: order.customer_name,
        customer_phone: order.phone,
        due_date: order.due_date,
        due_time: order.due_time,
        note: order.note,
        items: (order.products as Line[]).map(({ product_id, name, quantity, price }) => ({
          product_id,
          name,
          quantity,
          unit_price_minor_units: String(price),
        })),
        total_minor_units: String(order.total),
        advance_minor_units: String(paid.reduce((sum, { amount }) => sum + amount, -refunded)),
        status: delivered ? "delivered" : "pending",
        // Who may not read someone else's delivery sees it when its last payment was made.
        delivered_at: delivered ? deliveredAt.get(order.id) || paid.at(-1)?.at || null : null,
        methods: [...new Set(paid.map(({ method }) => method))],
      };
    })
    .toSorted(
      (a, b) =>
        b.status.localeCompare(a.status) ||
        (a.status === "delivered"
          ? (b.delivered_at ?? "").localeCompare(a.delivered_at ?? "")
          : `${a.due_date}${a.due_time}`.localeCompare(`${b.due_date}${b.due_time}`)),
    );
}

/** The open shift, also when this member opened or closed it and that has not synced. */
function openRegister(copy: BusinessCopy, pending: PendingOperation[]) {
  const kept = pending.filter(({ error }) => !error);
  const closed = kept.flatMap((operation) =>
    operation.type === "cash.close" ? [dataOf<"cash.close">(operation).cash_register_id] : [],
  );
  return [
    ...copy.cash_registers.filter((entry) => !entry.closing_operation_id),
    ...kept.filter(({ type }) => type === "cash.open"),
  ].find(({ id }) => !closed.includes(id))?.id;
}

/** Everything Encargos shows, from the copy on this device plus what this member has not synced. */
export function ordersView(copy: BusinessCopy, pending: PendingOperation[], userId: string) {
  const raw = copy.business;
  const me = copy.members.find((entry) => entry.user_id === userId);
  const orders = ordersFrom(copy, pending);
  const customerOf = (id: string) => orders.find((order) => order.id === id)?.customer_name;
  return {
    business: {
      id: copy.id,
      name: raw.name,
      accent: raw.accent,
      currency: raw.currency,
      locale: raw.locale,
      time_zone: raw.time_zone,
      enabled_modules: raw.modules,
    },
    permissions: Object.fromEntries((me?.permissions ?? []).map((id) => [id, true])) as Record<
      string,
      boolean
    >,
    operator: me?.name ?? me?.email ?? null,
    orders,
    products: copy.products
      .map(
        (product): Product => ({
          id: product.id,
          name: product.name,
          price_minor_units: String(product.price),
          sale_mode: product.sale_mode,
          active: product.active,
          category: product.category,
        }),
      )
      .toSorted((a, b) => a.name.localeCompare(b.name)),
    canCollect: Boolean(me?.permissions.includes("payments.write")),
    /** Every charge belongs to an open shift, whatever its method. */
    registerId: openRegister(copy, pending),
    exactCash: raw.cash_entry_mode === "exact",
    payment: {
      methods: raw.payment_methods as OtherMethod[],
      nequi: raw.nequi_account,
      breb: raw.breb_key,
    } satisfies PaymentSettings,
    /** What the server did not take, in words: it stays until someone discards it. */
    rejected: pending.flatMap((operation) => {
      const { id, type, error } = operation;
      if (!error) return [];
      if (type === "order.create")
        return [
          { id, error, what: `Encargo de ${dataOf<"order.create">(operation).customer_name}` },
        ];
      const data = operation.data as { order_id?: string };
      if (!data.order_id) return [];
      const what = type === "order.deliver" ? "Entrega" : "Cobro";
      const customer = customerOf(data.order_id);
      return [{ id, error, what: customer ? `${what} de ${customer}` : `${what} de un encargo` }];
    }),
    unsent: pending.filter(({ sent, error }) => !sent && !error).length,
  };
}

export type OrdersView = ReturnType<typeof ordersView>;
