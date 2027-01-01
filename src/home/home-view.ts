import { availableBusinessLinks } from "@/business/business-navigation-links";
import type { Business } from "@/sales/sales-model";
import { salesView } from "@/sales/sales-view";
import type { OtherMethod, PaymentSettings } from "@/sales/payment-methods";
import type { OrderItem, ScheduledOrder } from "@/scheduled-orders/order-model";
import type { PendingOperation } from "@/sync/outbox";
import type { BusinessCopy } from "@/sync/read-business";
import type { DirectTicket } from "./home-direct-sales";
import { buildHomeReviewCases } from "./home-review-cases";

export type HomeBusiness = Pick<
  Business,
  "id" | "name" | "locale" | "enabled_modules" | "currency" | "accent"
> & { time_zone: string };
export type HomeProduct = {
  id: string;
  name: string;
  price_minor_units: string;
  sale_mode: "quantity" | "amount";
};

/** The account name that makes a sale direct: one ticket, charged and handed over at once. */
export const directSaleName = "Venta directa";

const allDelivered = (items: { service_status: string }[]) =>
  items.length > 0 && items.every((item) => item.service_status === "delivered");

/** Everything Inicio shows, from the copy on this device plus what this member has not synced. */
export function homeView(copy: BusinessCopy, pending: PendingOperation[], userId: string) {
  const sales = salesView(copy, pending);
  const me = copy.members.find((entry) => entry.user_id === userId);
  const permissions: Record<string, boolean> = Object.fromEntries(
    (me?.permissions ?? []).map((permission) => [permission, true]),
  );
  const links = availableBusinessLinks(copy.business.modules, permissions);
  const has = (module: (typeof links)[number]["key"]) => links.some(({ key }) => key === module);

  const operations = new Map(copy.operations.map((entry) => [entry.id, entry]));
  /** Empty when this member may not read who did it and when. */
  const recordedAt = (id: string) => operations.get(id)?.recorded_at ?? "";
  const newestFirst = <T extends { operation_id: string }>(rows: T[]) =>
    rows.toSorted((a, b) => recordedAt(b.operation_id).localeCompare(recordedAt(a.operation_id)));

  const canCharge = Boolean(permissions["payments.write"]);
  const canManageCash = Boolean(permissions["cash_registers.write"]);
  const seesCash = canCharge || canManageCash || Boolean(permissions["payments.review"]);
  const canSell = has("pedidos") && Boolean(permissions["accounts.write"]);
  const accounts = sales.accounts.filter(({ status }) => status === "open");

  const receipts = Object.values(sales.receipts);
  const openedAt = sales.cash?.opened_at;
  const inShift = new Set(
    copy.payments
      .filter((payment) => payment.cash_register_id === sales.cash?.id)
      .map((payment) => payment.id)
      .concat(
        pending.flatMap(({ id, type, data }) =>
          type === "payment.create" &&
          (data as { cash_register_id?: string }).cash_register_id === sales.cash?.id
            ? [id]
            : [],
        ),
      ),
  );
  const directSales: DirectTicket[] = receipts
    .filter(({ account, payment }) => account.name === directSaleName && inShift.has(payment.id))
    .map(({ account, items, payment, paidAt }) => ({
      id: account.id,
      paid_at: paidAt,
      summary: items
        .map(({ quantity, product_name }) =>
          (quantity ?? 1) > 1 ? `${quantity} × ${product_name}` : product_name,
        )
        .join(", "),
      method: payment.method ?? "efectivo",
      total_minor_units: payment.total_minor_units,
    }))
    .toSorted((a, b) => b.paid_at.localeCompare(a.paid_at));

  const stock = has("inventario")
    ? copy.inventory_items
        .filter(({ active }) => active)
        .map(({ id, name, unit }) => ({
          name,
          unit,
          quantity: copy.inventory_movements
            .filter((movement) => movement.inventory_item_id === id)
            .reduce((total, movement) => total + Number(movement.quantity), 0),
        }))
        .toSorted((a, b) => a.name.localeCompare(b.name))
    : null;

  const orders = has("encargos")
    ? copy.orders
        .filter(({ status }) => status === "pending")
        .toSorted((a, b) =>
          `${a.due_date}${a.due_time}`.localeCompare(`${b.due_date}${b.due_time}`),
        )
        .map(
          (order): ScheduledOrder => ({
            id: order.id,
            number: order.number,
            customer_name: order.customer_name,
            customer_phone: order.phone,
            due_date: order.due_date,
            due_time: order.due_time,
            note: order.note,
            items: (
              order.products as {
                product_id: string;
                name: string;
                quantity: number;
                price: number;
              }[]
            ).map(
              ({ price, ...line }): OrderItem => ({
                ...line,
                unit_price_minor_units: String(price),
              }),
            ),
            total_minor_units: String(order.total),
            advance_minor_units: String(
              copy.payments
                .filter((entry) => entry.order_id === order.id && entry.status !== "duplicate")
                .reduce((total, entry) => total + entry.amount, 0),
            ),
            status: "pending",
            delivered_at: null,
          }),
        )
    : null;

  const business: HomeBusiness = { ...sales.business, time_zone: copy.business.time_zone };
  return {
    business,
    permissions,
    links,
    operator: me?.name ?? me?.email ?? null,
    /** Nobody has charged yet, and this member can set up what is missing for the first sale. */
    firstUse:
      has("pedidos") &&
      Boolean(permissions["products.write"]) &&
      canManageCash &&
      !copy.payments.length &&
      // A rejected first charge leaves too, so that its reason is seen.
      !pending.some(({ type }) => type === "payment.create"),
    canSell,
    canCharge,
    canManageCash,
    cashStatus: !seesCash
      ? ("unknown" as const)
      : sales.cash
        ? ("open" as const)
        : ("closed" as const),
    openedAt,
    cashSummary: seesCash ? sales.cashSummary : null,
    accounts: has("pedidos") ? accounts : [],
    items: sales.items,
    tables: has("mesas")
      ? sales.tables.map((table) => {
          const mine = accounts.filter(({ table_id }) => table_id === table.id);
          const lines = mine.flatMap(({ id }) => sales.items[id] ?? []);
          return {
            id: table.id,
            name: table.name,
            accountId: mine[0]?.id,
            total: lines.reduce(
              (sum, line) => sum + BigInt(line.line_total_minor_units),
              BigInt(0),
            ),
            state: !mine.length
              ? ("free" as const)
              : allDelivered(lines)
                ? ("bill" as const)
                : lines.length
                  ? ("busy" as const)
                  : ("new" as const),
          };
        })
      : null,
    products: sales.products as HomeProduct[],
    directSales: canCharge || canManageCash ? directSales : [],
    orders,
    payment: {
      methods: copy.business.payment_methods as OtherMethod[],
      nequi: copy.business.nequi_account,
      breb: copy.business.breb_key,
    } satisfies PaymentSettings,
    stock,
    expenses: has("gastos")
      ? newestFirst(copy.expenses).map((expense) => ({
          amount: expense.amount,
          description: expense.description,
          receipt: Boolean(expense.receipt_path),
          recordedAt: recordedAt(expense.operation_id),
        }))
      : null,
    note: has("notas") ? (newestFirst(copy.notes)[0] ?? null) : null,
    recipe: has("notas")
      ? (newestFirst(copy.recipes.toSorted((a, b) => b.version - a.version))[0] ?? null)
      : null,
    reviewCases: permissions["payments.review"]
      ? buildHomeReviewCases(sales.underReview, copy, business)
      : [],
    rejected: pending.filter(({ error }) => error),
    pending: pending.filter(({ sent, error }) => !sent && !error).length,
  };
}

export type HomeView = ReturnType<typeof homeView>;

export function time(value: string, business: HomeBusiness) {
  return new Intl.DateTimeFormat(business.locale, {
    timeStyle: "short",
    timeZone: business.time_zone,
  }).format(new Date(value));
}

export function cashLabel(status: HomeView["cashStatus"]) {
  if (status === "open") return "Caja abierta";
  if (status === "closed") return "Caja cerrada";
  return "Caja sin confirmar";
}
