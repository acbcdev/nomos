import type { Row } from "@/backend/schema";
import type { Operations, PendingOperation } from "@/sync/outbox";
import type { BusinessCopy } from "@/sync/read-business";

type Item = Row<"account_items">;

const unitsOf = (item: Item) => item.quantity ?? 1;
export const left = (item: Item) => unitsOf(item) - item.cancelled_quantity!;
export const totalOf = (item: Item) =>
  item.quantity === null ? item.amount! * left(item) : item.price! * left(item);

/** The copy as it will be once the server takes the pending operations: it mirrors their SQL. */
export function applyOperation(copy: BusinessCopy, operation: PendingOperation) {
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
