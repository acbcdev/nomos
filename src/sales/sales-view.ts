import type { FloorArea } from "@/business/business-types";
import type { PendingOperation } from "@/sync/outbox";
import type { BusinessCopy } from "@/sync/read-business";
import type {
  Account,
  Business,
  CashRegister,
  CashSummary,
  Line,
  PaidAccount,
  Product,
  Receipt,
} from "./sales-model";
import { applyOperation, left, totalOf } from "./apply-operation";
import type { SaleTable } from "./storage";

/** Everything the sales screens show: the local copy plus what this member has not synced yet. */
export function salesView(source: BusinessCopy, pending: PendingOperation[]) {
  const copy = structuredClone(source);
  for (const operation of pending) if (!operation.error) applyOperation(copy, operation);

  const unsent = new Set(pending.filter((item) => !item.sent).map((item) => item.id));
  const operations = new Map(copy.operations.map((entry) => [entry.id, entry]));
  const recordedAt = (id: string | null) => operations.get(id!)?.recorded_at ?? "";
  const authorOf = (id: string | null) => {
    const member = copy.member_names.find((entry) => entry.id === operations.get(id!)?.member_id);
    return member?.name ?? "Otro miembro";
  };
  const oldestFirst = <T extends { operation_id: string | null }>(rows: T[]) =>
    rows.toSorted((a, b) => recordedAt(a.operation_id).localeCompare(recordedAt(b.operation_id)));

  const raw = copy.business;
  const business = {
    id: copy.id,
    name: raw.name,
    currency: raw.currency,
    locale: raw.locale,
    accent: raw.accent,
    time_zone: raw.time_zone,
    enabled_modules: raw.modules,
    floor_areas: raw.areas as FloorArea[],
    cash_entry_mode: raw.cash_entry_mode,
    counter_payment_timing: raw.counter_payment_timing,
    takeout_payment_timing: raw.takeout_payment_timing,
    refund_mode: raw.refund_mode,
    counter_service_tracking: raw.counter_service_tracking,
    takeout_service_tracking: raw.takeout_service_tracking,
  } as Business;

  const products = copy.products
    .filter((product) => product.active)
    .toSorted((a, b) => a.name!.localeCompare(b.name!))
    .map(
      (product) =>
        ({
          id: product.id,
          name: product.name,
          price_minor_units: String(product.price),
          sale_mode: product.sale_mode,
          category: product.category,
        }) as Product,
    );

  const items: Record<string, Line[]> = {};
  for (const item of oldestFirst(copy.account_items)) {
    if (!left(item)) continue;
    const delivered = item.delivered_quantity!;
    (items[item.account_id!] ??= []).push({
      id: item.id!,
      product_id: item.product_id!,
      product_name: item.name!,
      sale_mode: item.sale_mode!,
      quantity: item.quantity === null ? null : left(item),
      unit_price_minor_units: String(item.price),
      line_total_minor_units: String(totalOf(item)),
      service_status: delivered >= left(item) ? "delivered" : "pending",
      ready_quantity: item.ready_quantity!,
      delivered_quantity: delivered,
    });
  }

  const delivering = (id: string) =>
    (items[id] ?? []).some((line) => line.service_status === "pending");
  const accounts: Account[] = oldestFirst(copy.accounts)
    .filter(
      (entry) => entry.status === "open" || (entry.status === "paid" && delivering(entry.id!)),
    )
    .map((entry) => ({
      id: entry.id!,
      name: entry.name!,
      service_mode: entry.mode as Account["service_mode"],
      cash_entry_mode_at_open: entry.cash_entry_mode as Account["cash_entry_mode_at_open"],
      payment_timing_at_open: entry.payment_timing as Account["payment_timing_at_open"],
      service_tracking_at_open: entry.service_tracking!,
      status: entry.status as Account["status"],
      table_id: entry.table_id,
      created_at: recordedAt(entry.operation_id),
    }));

  const receipts: Record<string, Receipt> = {};
  const paidAccounts: PaidAccount[] = [];
  for (const payment of oldestFirst(copy.payments).toReversed()) {
    const account = copy.accounts.find((entry) => entry.id === payment.account_id);
    if (!account || payment.status !== "valid" || receipts[account.id!]) continue;
    const paidAt = recordedAt(payment.operation_id);
    const refunds = oldestFirst(copy.refunds).filter(
      (entry) => entry.payment_id === payment.id && entry.status !== "duplicate",
    );
    paidAccounts.push({
      id: account.id!,
      name: account.name!,
      paid_at: paidAt,
      table_id: account.table_id,
    });
    receipts[account.id!] = {
      business: { name: business.name, currency: business.currency, locale: business.locale },
      account: { id: account.id!, name: account.name!, table_id: account.table_id },
      items: items[account.id!] ?? [],
      payment: {
        id: payment.id!,
        total_minor_units: String(payment.amount),
        received_minor_units: String(payment.received),
        change_minor_units: String(payment.received! - payment.amount!),
        created_at: paidAt,
        method: payment.method!,
        reference: payment.reference!,
      },
      issuer: authorOf(payment.operation_id),
      paidAt,
      reissuedAt: paidAt,
      syncStatus: unsent.has(payment.id!) ? "pending" : "sent",
      refunds: refunds.map((entry) => ({
        id: entry.id!,
        amount_minor_units: String(entry.amount),
        reason: entry.reason!,
        recorded_at: recordedAt(entry.operation_id),
        created_at: recordedAt(entry.operation_id),
        actor: authorOf(entry.operation_id),
        permission: "",
        device_id: "",
        needs_review: entry.status === "review",
      })),
      refundItems: refunds
        .filter((entry) => entry.account_item_id)
        .map((entry) => ({
          refund_id: entry.id!,
          item_id: entry.account_item_id!,
          quantity: entry.quantity,
          amount_minor_units: String(entry.amount),
        })),
    };
  }

  const tables: SaleTable[] = copy.tables
    .filter((table) => !table.removed_at)
    .toSorted((a, b) => a.name!.localeCompare(b.name!, "es", { numeric: true }))
    .map((table) => ({
      id: table.id!,
      name: table.name!,
      status: accounts.some((entry) => entry.table_id === table.id) ? "occupied" : "available",
      area: table.area,
      kind: table.shape as SaleTable["kind"],
      grid_col: table.grid_col,
      grid_row: table.grid_row,
    }));

  const register = copy.cash_registers.find((entry) => !entry.closing_operation_id);
  let cash: CashRegister | null = null;
  let cashSummary: CashSummary | null = null;
  if (register) {
    cash = {
      id: register.id!,
      opening_amount_minor_units: String(register.opening_amount),
      opened_at: recordedAt(register.operation_id),
    } as CashRegister;
    const payments = copy.payments.filter(
      (entry) => entry.cash_register_id === register.id && entry.status !== "duplicate",
    );
    const refunded = copy.refunds.filter(
      (entry) =>
        entry.cash_register_id === register.id &&
        entry.status !== "duplicate" &&
        copy.payments.find((payment) => payment.id === entry.payment_id)?.method === "efectivo",
    );
    const movements = oldestFirst(copy.cash_movements).filter(
      (entry) => entry.cash_register_id === register.id,
    );
    const byMethod: Record<string, number> = {};
    for (const payment of payments)
      byMethod[payment.method!] = (byMethod[payment.method!] ?? 0) + payment.amount!;
    const { efectivo = 0, ...others } = byMethod;
    const sum = (rows: { amount: number | null }[]) =>
      rows.reduce((total, entry) => total + entry.amount!, 0);
    const expenses = sum(copy.expenses.filter((entry) => entry.cash_register_id === register.id));
    const expected =
      register.opening_amount! +
      efectivo -
      sum(refunded) +
      sum(movements.filter((entry) => entry.direction === "in")) -
      sum(movements.filter((entry) => entry.direction === "out")) -
      expenses;
    cashSummary = {
      register: cash,
      expected_amount_minor_units: String(expected),
      time_review_pending: false,
      refund_review_pending: false,
      expenses_minor_units: String(expenses),
      collected_by_method: Object.fromEntries(
        Object.entries(others).map(([method, amount]) => [method, String(amount)]),
      ),
      participants: [],
      movements: movements.map((entry) => ({
        direction: entry.direction as "in" | "out",
        amount_minor_units: String(entry.amount),
        reason: entry.reason!,
        created_at: recordedAt(entry.operation_id),
        recorded_at: recordedAt(entry.operation_id),
        created_by: "",
        device_id: "",
        actor: authorOf(entry.operation_id),
        permission: "",
      })),
    };
  }

  return {
    business,
    products,
    tables,
    accounts,
    items,
    paidAccounts: paidAccounts.slice(0, 20),
    receipts,
    cash,
    cashSummary,
    underReview: {
      payments: copy.payments.filter((entry) => entry.status === "review"),
      refunds: copy.refunds.filter((entry) => entry.status === "review"),
    },
  };
}
