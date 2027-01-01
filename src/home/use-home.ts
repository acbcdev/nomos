import { useMemo } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";
import type { NewOperation } from "@/sync/outbox";
import { useBusiness } from "@/sync/use-business";
import { homeActions } from "./home-actions";
import { homeView } from "./home-view";

/** Inicio's state: the business on this device, and what can be done with it from here. */
export function useHome() {
  useRegisterSW();
  const { copy, pending, member, loading, isOnline, error, recordAll, applyNow, sync, discard } =
    useBusiness();

  const home = useMemo(() => {
    if (!copy || !member) return null;
    const view = homeView(copy, pending, member.userId);
    const applyAll = async (operations: NewOperation[]) => {
      for (const { type, data } of operations) {
        const failure = await applyNow(type, data);
        if (failure) return failure;
      }
      return null;
    };
    return { view, actions: homeActions(view, copy, { recordAll, applyAll }) };
  }, [copy, pending, member, recordAll, applyNow]);

  return {
    view: home?.view ?? null,
    actions: home?.actions ?? null,
    loading,
    entered: Boolean(member),
    online: isOnline,
    error,
    sync: () => void sync(),
    discard: (id: string) => void discard(id),
  };
}
