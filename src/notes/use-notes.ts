import { useMemo } from "react";
import { useBusiness } from "@/sync/use-business";
import { notesActions } from "./notes-actions";
import { notesView } from "./notes-view";

/** Notas' state: the business on this device, and what can be written in it. */
export function useNotes() {
  const business = useBusiness();
  const { copy, pending, member, loading, syncing, error } = business;
  const { recordAll, applyNow, sync, discard } = business;
  const notes = useMemo(() => {
    if (!copy || !member) return null;
    const view = notesView(copy, pending, member.userId);
    return { view, actions: notesActions(view, { recordAll, applyNow }) };
  }, [copy, pending, member, recordAll, applyNow]);

  return {
    view: notes?.view ?? null,
    actions: notes?.actions ?? null,
    entered: Boolean(member),
    loading,
    syncing,
    error,
    sync: () => void sync(),
    discard: (id: string) => void discard(id),
  };
}
