import { useEffect, useState } from "react";
import { attempt } from "@/lib/utils";
import { errorText, syncDrafts } from "./expense-views";
import {
  client,
  noExpenses,
  readExpenses,
  uploadDraft,
  type LoadedExpenses,
} from "./read-expenses";
import { expenseStorage, type ExpenseDraft } from "./storage";
import type { RunExpenseAction } from "./use-expense-form";

/** What Gastos shows for the active business, and the writes it can make. */
export function useExpenses() {
  const [loaded, setLoaded] = useState(noExpenses);
  const [loading, setLoading] = useState(true);
  const { business } = loaded;
  const setDrafts = (next: ExpenseDraft[]) =>
    setLoaded((current) => ({ ...current, drafts: next }));
  const [working, setWorking] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  async function load() {
    const apply = (patch: Partial<LoadedExpenses>) =>
      setLoaded((current) => ({ ...current, ...patch }));
    apply(await readExpenses(apply));
  }
  useEffect(() => {
    void load()
      .catch((cause) => setError(errorText(cause)))
      .finally(() => setLoading(false));
  }, []);

  async function syncDraft(draft: ExpenseDraft) {
    await uploadDraft(draft);
    setDrafts(await expenseStorage.list(draft.businessId));
    await load();
  }
  async function storeDraft(draft: ExpenseDraft) {
    await expenseStorage.put(draft);
    setDrafts(await expenseStorage.list(draft.businessId));
  }
  const run: RunExpenseAction = async (action) => {
    setWorking(true);
    setError("");
    setNotice("");
    const failure = await attempt(async () => setNotice(await action()));
    if (failure) setError(errorText(failure.cause));
    setWorking(false);
  };
  function syncPending() {
    if (!business) return;
    void run(async () => {
      await syncDrafts(await expenseStorage.pending(business.id), syncDraft);
      return "Sincronización manual terminada.";
    });
  }
  function syncSingleDraft(draft: ExpenseDraft) {
    void run(async () => {
      await syncDraft(draft);
      return "Gasto sincronizado.";
    });
  }
  function linkExpenseToInventory(expenseId: string, movementId: string) {
    if (!business) return;
    void run(async () => {
      const result = await client!.rpc("link_business_expense_inventory", {
        p_business_id: business.id,
        p_expense_operation_id: expenseId,
        p_inventory_operation_id: movementId,
      });
      if (result.error) throw result.error;
      await load();
      return "Gasto y entrada vinculados; el enlace no registra otro gasto, existencia o salida.";
    });
  }
  async function openReceipt(path: string) {
    const result = await client!.storage.from("business-files").createSignedUrl(path, 60);
    if (result.error) setError(errorText(result.error));
    else window.open(result.data.signedUrl, "_blank", "noopener");
  }

  return {
    loaded,
    loading,
    working,
    notice,
    error,
    run,
    storeDraft,
    syncDraft,
    syncPending,
    syncSingleDraft,
    linkExpenseToInventory,
    openReceipt,
  };
}
