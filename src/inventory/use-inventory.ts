import { useMemo } from "react";
import { useBusiness } from "@/sync/use-business";
import { inventoryActions } from "./inventory-actions";
import { inventoryView } from "./inventory-view";

/** Inventario's state: the business on this device, and what can be done with its stock. */
export function useInventory() {
  const business = useBusiness();
  const { copy, pending, member, loading, syncing, isOnline, error } = business;
  const { recordAll, applyNow, sync, discard } = business;
  const view = useMemo(
    () => (copy && member ? inventoryView(copy, pending, member.userId) : null),
    [copy, pending, member],
  );
  const actions = useMemo(() => inventoryActions({ recordAll, applyNow }), [recordAll, applyNow]);

  return {
    view,
    actions,
    entered: Boolean(member),
    loading,
    syncing,
    online: isOnline,
    error,
    sync: () => void sync(),
    discard: (id: string) => void discard(id),
  };
}
