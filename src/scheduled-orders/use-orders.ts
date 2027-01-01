import { useMemo } from "react";
import { useBusiness } from "@/sync/use-business";
import { orderActions } from "./order-actions";
import { ordersView } from "./orders-view";

/** Encargos' state: the business on this device, and what can be done with its orders. */
export function useOrders() {
  const { copy, pending, member, loading, syncing, isOnline, error, recordAll, sync, discard } =
    useBusiness();
  const orders = useMemo(() => {
    if (!copy || !member) return null;
    const view = ordersView(copy, pending, member.userId);
    return { view, actions: orderActions(view, recordAll) };
  }, [copy, pending, member, recordAll]);

  return {
    view: orders?.view ?? null,
    actions: orders?.actions ?? null,
    entered: Boolean(member),
    loading,
    syncing,
    online: isOnline,
    error,
    sync: () => void sync(),
    discard: (id: string) => void discard(id),
  };
}
