import { useEffect, useMemo, useState } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";
import { salesView } from "@/sales/sales-view";
import { receiptPath, receipts } from "@/sync/receipts";
import { client, useBusiness } from "@/sync/use-business";
import { expensesView } from "./expense-views";

/** An expense as the form hands it over. */
export type NewExpense = { amount: bigint; description: string; cash: boolean; file: File | null };

const none: ReadonlyMap<string, string> = new Map();

/** Gastos: the business on this device, and what can be written to it from here. */
export function useExpenses() {
  useRegisterSW();
  const { member, me, can, copy, pending, loading, syncing, isOnline, error, ...shared } =
    useBusiness();
  const [waiting, setWaiting] = useState(none);
  const [receiptError, setReceiptError] = useState("");

  // Files leave this device while it syncs, so they are counted again when it ends.
  useEffect(() => {
    if (!member) return;
    let alive = true;
    void receipts.waiting(member.businessId, member.userId).then((names) => {
      if (alive) setWaiting(names);
    });
    return () => {
      alive = false;
    };
  }, [member, pending, syncing]);

  const view = useMemo(
    () => (copy ? expensesView(copy, pending, waiting) : null),
    [copy, pending, waiting],
  );
  const sales = useMemo(() => (copy ? salesView(copy, pending) : null), [copy, pending]);
  const cash = sales?.cash ?? null;
  const expected = sales?.cashSummary?.expected_amount_minor_units;

  /** Saves the expense on this device, with its receipt; both are sent when there is connection. */
  async function save({ amount, description, cash: fromCash, file }: NewExpense) {
    if (!member) return;
    const id = crypto.randomUUID();
    if (file) await receipts.keep(id, member.businessId, member.userId, file);
    try {
      await shared.recordAll([
        {
          id,
          type: "expense.create",
          data: {
            amount: Number(amount),
            description,
            receipt_path: file ? receiptPath(member.businessId, id) : undefined,
            cash_register_id: fromCash ? cash?.id : undefined,
          },
        },
      ]);
    } catch (cause) {
      await receipts.forget(id);
      throw cause;
    }
  }

  async function openReceipt(id: string) {
    if (!member) return;
    setReceiptError("");
    // Opened before waiting for the file: browsers block a tab that comes later.
    const tab = window.open("", "_blank");
    const file =
      (await receipts.open(id)) ??
      (await client?.storage.from("business-files").download(receiptPath(member.businessId, id)))
        ?.data;
    if (!file) {
      tab?.close();
      setReceiptError("No se pudo abrir el comprobante. Puede que aún no se haya subido.");
      return;
    }
    const url = URL.createObjectURL(file);
    if (tab) tab.location.href = url;
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  return {
    business: sales?.business ?? null,
    me,
    can,
    view,
    cash: cash && expected !== undefined ? { expected: BigInt(expected) } : null,
    pendingCount: pending.filter((item) => !item.sent && !item.error).length,
    loading,
    syncing,
    online: isOnline,
    error: receiptError || error,
    save,
    link: (expenseId: string, entryId: string) =>
      void shared.record("expense.link", {
        expense_id: expenseId,
        inventory_movement_id: entryId,
      }),
    openReceipt: (id: string) => void openReceipt(id),
    discard: (id: string) => void shared.discard(id),
    sync: () => void shared.sync(),
  };
}
