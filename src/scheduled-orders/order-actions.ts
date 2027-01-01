import { keep, type ActionResult } from "@/sync/keep";
import type { NewOperation } from "@/sync/outbox";
import { code, money, owed, type ScheduledOrder } from "./order-model";
import type { OrdersView } from "./orders-view";
import type { OrderDraft, OrderMethod } from "./use-order-draft";

/** How the balance is paid; `receivedMinor` is the cash handed over, change included. */
export type OrderCharge = { method: OrderMethod; receivedMinor: bigint; reference?: string };

/** What can be done with orders; it stays on this device and is sent when there is connection. */
export function orderActions(
  view: OrdersView,
  recordAll: (operations: NewOperation[]) => Promise<string[]>,
) {
  const register = view.registerId;

  function charge(
    orderId: string,
    amount: bigint,
    { method, receivedMinor, reference }: OrderCharge,
  ) {
    if (!register) return "Abre la caja primero.";
    if (method !== "efectivo" && !navigator.onLine)
      return "Sin conexión solo se puede cobrar en efectivo.";
    return {
      type: "payment.create",
      data: {
        order_id: orderId,
        cash_register_id: register,
        method,
        amount: Number(amount),
        received: Number(receivedMinor),
        ...(reference && { reference }),
      },
    } satisfies NewOperation;
  }

  return {
    /** Takes the order and, if the customer leaves one, its advance. */
    async create(draft: OrderDraft): Promise<ActionResult> {
      const id = crypto.randomUUID();
      const operations: NewOperation[] = [
        {
          id,
          type: "order.create",
          data: {
            customer_name: draft.customerName,
            phone: draft.customerPhone,
            due_date: draft.dueDate,
            due_time: draft.dueTime,
            note: draft.note,
            products: draft.items,
          },
        },
      ];
      const advance = BigInt(draft.advanceMinor);
      if (advance) {
        const payment = charge(id, advance, { method: draft.method, receivedMinor: advance });
        if (typeof payment === "string") return { ok: false, message: payment };
        operations.push(payment);
      }
      return keep(recordAll, operations, `Encargo de ${draft.customerName} guardado`);
    },

    /** Charges what is left, if anything, and hands the order over. */
    async deliver(order: ScheduledOrder, how: OrderCharge): Promise<ActionResult> {
      const balance = owed(order);
      const operations: NewOperation[] = [];
      if (balance) {
        const payment = charge(order.id, balance, how);
        if (typeof payment === "string") return { ok: false, message: payment };
        operations.push(payment);
      }
      operations.push({ type: "order.deliver", data: { order_id: order.id } });
      return keep(
        recordAll,
        operations,
        `${code(order.number)} entregado${balance ? ` · saldo ${money(balance, view.business)} cobrado` : ""}`,
      );
    },
  };
}

export type OrderActions = ReturnType<typeof orderActions>;
