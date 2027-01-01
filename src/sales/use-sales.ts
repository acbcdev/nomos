import { accountActions } from "./account-actions";
import { saleActions } from "./sale-actions";
import type { SalesContext } from "./sales-model";
import { useSalesCore } from "./use-sales-core";

/** Sales state: the local copy plus this member's pending operations, and the actions on it. */
export function useSales() {
  const core = useSalesCore();
  const {
    view,
    business,
    accounts,
    selectedAccount,
    items,
    receipt,
    paymentTiming,
    cashEntryMode,
    decimalSeparator,
    payment,
    pendingSalesCount,
    rejected,
    pedidosEnabled,
    perform,
    saved,
    requirePedidosEnabled,
    selectSalesAccount,
    accountId,
    setReceiptAccountId,
    chargedId,
    error,
    setError,
    notice,
    setNotice,
    working,
    member,
    me,
    can,
    loading,
    isOnline,
    record,
    sync,
    shared,
  } = core;

  /** Feedback and actions every section shares, once someone may operate. */
  const ctx: SalesContext | null =
    business && member
      ? {
          business,
          isOnline,
          decimalSeparator,
          working,
          can,
          record,
          perform,
          fail: setError,
          confirm: saved,
          requirePedidosEnabled,
        }
      : null;

  return {
    ...accountActions(core),
    ...saleActions(core),
    accountId,
    accounts,
    business,
    cash: view?.cash ?? null,
    cashEntryMode,
    cashSummary: view?.cashSummary ?? null,
    charged: view?.receipts[chargedId] ?? null,
    ctx,
    dismiss: () => {
      setError("");
      setNotice("");
    },
    discard: shared.discard,
    error: error || shared.error,
    isOnline,
    items,
    itemsByAccount: view?.items ?? {},
    loadReceipt: setReceiptAccountId,
    loading,
    member: me ? { name: me.name ?? me.email, permissions: me.permissions } : null,
    notice,
    paidAccounts: view?.paidAccounts ?? [],
    payment,
    paymentTiming,
    pedidosEnabled,
    pendingSalesCount,
    products: view?.products ?? [],
    receipt,
    receipts: view?.receipts ?? {},
    rejected,
    selectSalesAccount,
    selectedAccount,
    syncSales: () =>
      perform(async () => {
        if (await sync()) setNotice("Sincronizado.");
      }),
    tables: view?.tables ?? [],
    syncing: shared.syncing,
    underReview: view?.underReview ?? { payments: [], refunds: [] },
  };
}

export type SalesState = ReturnType<typeof useSales>;
