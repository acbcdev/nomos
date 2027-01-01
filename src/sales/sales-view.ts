import type { FloorArea } from "@/business/business-types";
import type { Row } from "@/backend/schema";
import type { Operations, PendingOperation } from "@/sync/outbox";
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
import type { SaleTable } from "./storage";

type Item = Row<"account_items">;

const unitsOf = (item: Item) => item.quantity ?? 1;
const left = (item: Item) => unitsOf(item) - item.cancelled_quantity!;
const totalOf = (item: Item) =>
  item.quantity === null ? item.amount! * left(item) : item.price! * left(item);

/** The copy as it will be once the server takes the pending operations: it mirrors their SQL. */
function apply(copy: BusinessCopy, operation: PendingOperation) {
  const { id, type, recordedAt } = operation;
  const data = operation.data as Record<string, unknown>;
  const member = copy.members.find((entry) => entry.user_id === operation.userId);
  copy.operations.push({
    id,
    member_id: member?.id ?? null,
    type,
    data: operation.data as Row<"operations">["data"],
    recorded_at: recordedAt,
  } as Row<"operations">);

  const account = (key = data.account_id) => copy.accounts.find((entry) => entry.id === key);
  const item = copy.account_items.find((entry) => entry.id === data.account_item_id);
  /** The units an operation moves: the ones it names, or all that can still move. */
  const units = (available: number) =>
    Math.min((data.quantity as number | undefined) ?? available, available);
  const closeIfEmpty = (accountId: string) => {
    const target = account(accountId);
    const alive = copy.account_items.some(
      (entry) => entry.account_id === accountId && left(entry) > 0,
    );
    if (target?.status === "open" && !alive) target.status = "cancelled";
  };

  switch (type) {
    case "account.create": {
      const input = data as Operations["account.create"];
      const counter = input.mode === "counter";
      const business = copy.business;
      copy.accounts.push({
        id,
        operation_id: id,
        name: input.name,
        mode: input.mode,
        table_id: input.table_id ?? null,
        status: "open",
        cash_entry_mode: business.cash_entry_mode,
        payment_timing: counter ? business.counter_payment_timing : business.takeout_payment_timing,
        service_tracking: counter
          ? business.counter_service_tracking
          : business.takeout_service_tracking,
      } as Row<"accounts">);
      break;
    }
    case "account.rename": {
      const target = account();
      if (target) target.name = data.name as string;
      break;
    }
    case "account.cancel":
      closeIfEmpty(data.account_id as string);
      break;
    case "item.add": {
      const input = data as Operations["item.add"];
      const product = copy.products.find((entry) => entry.id === input.product_id);
      if (!product) break;
      const price = input.price ?? product.price!;
      const quantity = product.sale_mode === "quantity" ? input.quantity! : null;
      copy.account_items.push({
        id,
        operation_id: id,
        account_id: input.account_id,
        product_id: input.product_id,
        name: input.name ?? product.name,
        price,
        sale_mode: product.sale_mode,
        quantity,
        amount: quantity === null ? input.amount! : price * quantity,
        ready_quantity: 0,
        delivered_quantity: input.delivered ? (quantity ?? 1) : 0,
        cancelled_quantity: 0,
        charged_quantity: null,
      } as Item);
      break;
    }
    case "item.prepare":
      if (item)
        item.ready_quantity! += units(left(item) - item.ready_quantity! - item.delivered_quantity!);
      break;
    case "item.deliver": {
      if (!item) break;
      const moved = units(left(item) - item.delivered_quantity!);
      item.delivered_quantity! += moved;
      item.ready_quantity = Math.max(0, item.ready_quantity! - moved);
      break;
    }
    case "item.cancel": {
      if (!item) break;
      item.cancelled_quantity! += units(left(item) - item.delivered_quantity!);
      item.ready_quantity = Math.min(item.ready_quantity!, left(item) - item.delivered_quantity!);
      closeIfEmpty(item.account_id!);
      break;
    }
    case "item.move": {
      if (!item) break;
      if (((data.quantity as number | undefined) ?? item.quantity) === item.quantity) {
        item.account_id = data.account_id as string;
        break;
      }
      const movable = left(item);
      const moved = units(movable);
      const delivered = Math.floor((item.delivered_quantity! * moved) / movable);
      const ready =
        Math.floor(((item.ready_quantity! + item.delivered_quantity!) * moved) / movable) -
        delivered;
      item.quantity! -= moved;
      item.amount = item.price! * item.quantity!;
      item.ready_quantity! -= ready;
      item.delivered_quantity! -= delivered;
      copy.account_items.push({
        ...item,
        id,
        operation_id: id,
        account_id: data.account_id as string,
        quantity: moved,
        amount: item.price! * moved,
        ready_quantity: ready,
        delivered_quantity: delivered,
        cancelled_quantity: 0,
      });
      break;
    }
    case "payment.create": {
      const input = operation.data as Operations["payment.create"];
      const target = "account_id" in input ? account(input.account_id) : undefined;
      // A second charge of a closed account is kept for someone to review.
      const duplicate = target && target.status !== "open";
      if (target && !duplicate) {
        target.status = "paid";
        for (const line of copy.account_items)
          if (line.account_id === target.id) line.charged_quantity = left(line);
      }
      copy.payments.push({
        id,
        operation_id: id,
        account_id: target?.id ?? null,
        order_id: "order_id" in input ? input.order_id : null,
        cash_register_id: input.cash_register_id,
        method: input.method,
        amount: input.amount,
        received: input.received ?? input.amount,
        reference: input.reference ?? "",
        status: duplicate ? "review" : "valid",
      } as Row<"payments">);
      break;
    }
    case "payment.correct": {
      const payment = copy.payments.find((entry) => entry.id === data.payment_id);
      if (payment) payment.received = data.received as number;
      break;
    }
    case "payment.review": {
      const payment = copy.payments.find((entry) => entry.id === data.payment_id);
      if (payment) payment.status = data.outcome === "duplicate" ? "duplicate" : "valid";
      break;
    }
    case "refund.create": {
      const input = data as Operations["refund.create"];
      const payment = copy.payments.find((entry) => entry.id === input.payment_id);
      const line = copy.account_items.find((entry) => entry.id === input.account_item_id);
      const earlier = copy.refunds.filter((entry) => entry.status !== "duplicate");
      const total = (rows: number[]) => rows.reduce((sum, value) => sum + value, 0);
      // Returning more money or units than were charged is kept for someone to review.
      const excess =
        input.amount >
          (payment?.amount ?? 0) -
            total(
              earlier
                .filter((entry) => entry.payment_id === input.payment_id)
                .map((entry) => entry.amount!),
            ) ||
        (line !== undefined &&
          (input.quantity ?? 1) +
            total(
              earlier
                .filter((entry) => entry.account_item_id === line.id)
                .map((entry) => entry.quantity ?? 1),
            ) >
            line.charged_quantity!);
      copy.refunds.push({
        ...input,
        id,
        operation_id: id,
        account_item_id: input.account_item_id ?? null,
        quantity: input.quantity ?? null,
        status: excess ? "review" : "valid",
      } as Row<"refunds">);
      break;
    }
    case "refund.review": {
      const refund = copy.refunds.find((entry) => entry.id === data.refund_id);
      if (refund) refund.status = data.outcome === "duplicate" ? "duplicate" : "valid";
      break;
    }
    case "cash.open":
      copy.cash_registers.push({
        id,
        operation_id: id,
        opening_amount: data.opening_amount as number,
        counted_amount: null,
        closing_operation_id: null,
      } as Row<"cash_registers">);
      break;
    case "cash.close": {
      const register = copy.cash_registers.find((entry) => entry.id === data.cash_register_id);
      if (register) {
        register.closing_operation_id = id;
        register.counted_amount = data.counted_amount as number;
      }
      break;
    }
    case "cash.movement":
      copy.cash_movements.push({
        ...(data as Operations["cash.movement"]),
        id,
        operation_id: id,
      } as Row<"cash_movements">);
      break;
    case "floor.save":
      for (const table of (data as Operations["floor.save"]).tables)
        if (!copy.tables.some((entry) => entry.id === table.id))
          copy.tables.push({
            id: table.id,
            name: table.name,
            shape: table.shape,
            area: table.area,
            grid_col: table.col,
            grid_row: table.row,
            removed_at: null,
          } as Row<"tables">);
      break;
  }
}

/** Everything the sales screens show: the local copy plus what this member has not synced yet. */
export function salesView(source: BusinessCopy, pending: PendingOperation[]) {
  const copy = structuredClone(source);
  for (const operation of pending) if (!operation.error) apply(copy, operation);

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
