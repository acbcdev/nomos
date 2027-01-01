import { useMemo, useState } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";
import { currencyScale, decimalSeparator as localeDecimalSeparator } from "@/business/money";
import { useBusiness } from "@/sync/use-business";
import { cashOnly, type OtherMethod, type PaymentSettings } from "./payment-methods";
import { ZERO, errorOf, type Account } from "./sales-model";
import { salesView } from "./sales-view";

/** What the sales actions share: the view of the business, the selected account and the feedback. */
export function useSalesCore() {
  useRegisterSW();
  const { member, me, can, copy, pending, latest, loading, isOnline, record, sync, ...shared } =
    useBusiness();
  const [accountId, setAccountId] = useState("");
  const [receiptAccountId, setReceiptAccountId] = useState("");
  /** The sale charged a moment ago, to say how much change to hand over. */
  const [chargedId, setChargedId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [working, setWorking] = useState(false);
  const view = useMemo(() => (copy ? salesView(copy, pending) : null), [copy, pending]);

  const business = view?.business ?? null;
  const pedidosEnabled = business?.enabled_modules.includes("pedidos") ?? false;
  const accounts = view?.accounts ?? [];
  const selectedAccount = accounts.find((account) => account.id === accountId);
  const items = view?.items[accountId] ?? [];
  const receipt = view?.receipts[receiptAccountId] ?? null;
  const timingOf = (account: Account | undefined) =>
    account?.payment_timing_at_open ??
    ((account?.service_mode ?? "counter") === "counter"
      ? business?.counter_payment_timing
      : business?.takeout_payment_timing) ??
    "before_service";
  const paymentTiming = timingOf(selectedAccount);
  const cashEntryMode =
    selectedAccount?.cash_entry_mode_at_open ?? business?.cash_entry_mode ?? "received";
  const decimalSeparator = business ? localeDecimalSeparator(business.locale) : ",";
  const scale = business ? currencyScale(business.currency, business.locale) : 0;
  const total = items.reduce((sum, item) => sum + BigInt(item.line_total_minor_units), ZERO);
  const payment: PaymentSettings = copy
    ? {
        methods: copy.business.payment_methods as OtherMethod[],
        nequi: copy.business.nequi_account!,
        breb: copy.business.breb_key!,
      }
    : cashOnly;
  const pendingSalesCount = pending.filter((item) => !item.sent && !item.error).length;
  const rejected = pending.filter((item) => item.error);

  async function perform(task: () => Promise<unknown>) {
    setWorking(true);
    setError("");
    try {
      await task();
    } catch (cause) {
      setError(errorOf(cause));
    }
    setWorking(false);
  }

  const saved = (message: string) =>
    setNotice(navigator.onLine ? message : `${message} Pendiente de sincronizar.`);

  function requirePedidosEnabled() {
    if (pedidosEnabled) return true;
    setError(
      "Pedidos está desactivado. Los datos se conservan para consulta y no se admiten operaciones nuevas.",
    );
    return false;
  }

  function selectSalesAccount(id: string) {
    setAccountId(id);
    setChargedId("");
    setError("");
  }

  return {
    view,
    business,
    accounts,
    selectedAccount,
    items,
    receipt,
    timingOf,
    paymentTiming,
    cashEntryMode,
    decimalSeparator,
    scale,
    total,
    payment,
    pendingSalesCount,
    rejected,
    pedidosEnabled,
    perform,
    saved,
    requirePedidosEnabled,
    selectSalesAccount,
    accountId,
    setAccountId,
    setReceiptAccountId,
    chargedId,
    setChargedId,
    error,
    setError,
    notice,
    setNotice,
    working,
    member,
    me,
    can,
    latest,
    loading,
    isOnline,
    record,
    sync,
    shared,
  };
}

export type SalesCore = ReturnType<typeof useSalesCore>;
