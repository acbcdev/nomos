import { useRef, useState } from "react";
import type { BackendClient } from "@/business/business-types";
import type { OrderDraft } from "./use-order-draft";
import { code, money, owed, type OrderBusiness, type ScheduledOrder } from "./order-model";

/** Saves and delivers orders. Each write resolves to whether the server took it. */
export function useOrderWrites({
  client,
  business,
  actorId,
  deviceId,
  onRefresh,
}: {
  client: BackendClient;
  business: OrderBusiness;
  actorId: string;
  deviceId: string;
  onRefresh: () => void;
}) {
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  // A retry of the same write reuses its operation ids, so the server records it once.
  const attempts = useRef(new Map<string, { operation: string; cash: string }>());
  function attempt(key: string) {
    const ids = attempts.current.get(key) ?? {
      operation: crypto.randomUUID(),
      cash: crypto.randomUUID(),
    };
    attempts.current.set(key, ids);
    return ids;
  }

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
    const key = JSON.stringify(draft);
    const ids = attempt(key);
    const saved = await run(
      () =>
        client.rpc("create_business_scheduled_order", {
          p_operation_id: ids.operation,
          p_business_id: business.id,
          p_device_id: deviceId,
          p_actor_id: actorId,
          p_customer_name: draft.customerName,
          p_customer_phone: draft.customerPhone,
          p_due_date: draft.dueDate,
          p_due_time: draft.dueTime,
          p_items: draft.items,
          p_advance: draft.advanceMinor,
          p_cash_operation_id: ids.cash,
          p_note: draft.note,
          p_method: draft.method,
        }),
      (data) => `${code((data as { number: number }).number)} guardado`,
    );
    if (!saved) return false;
    attempts.current.delete(key);
    return true;
  }

  async function deliver(order: ScheduledOrder, method = "efectivo") {
    const balance = owed(order);
    const ids = attempt(order.id);
    const saved = await run(
      () =>
        client.rpc("deliver_business_scheduled_order", {
          p_operation_id: ids.operation,
          p_business_id: business.id,
          p_order_id: order.id,
          p_device_id: deviceId,
          p_actor_id: actorId,
          p_cash_operation_id: ids.cash,
          p_method: method,
        }),
      () =>
        `${code(order.number)} entregado${balance ? ` · saldo ${money(balance, business)} cobrado` : ""}`,
    );
    if (!saved) return false;
    attempts.current.delete(order.id);
    return true;
  }

  return { working, message, error, create, deliver };
}
