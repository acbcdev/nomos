import { useEffect, useMemo, useState } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";
import {
  currencyScale,
  decimalSeparator as localeDecimalSeparator,
  formatMinorUnits,
  parseMinorUnits,
} from "@/business/money";
import type { BusinessNavigationKey } from "@/business/business-navigation-links";
import type { Operations } from "@/sync/outbox";
import { useBusiness } from "@/sync/use-business";
import { allocateTransfer } from "./allocation";
import {
  cashOnly,
  type OtherMethod,
  type PaymentSettings,
  type PaymentVia,
} from "./payment-methods";
import {
  ZERO,
  errorOf,
  minorUnitsInput,
  type Account,
  type Line,
  type Product,
  type SalesContext,
} from "./sales-model";
import { salesView } from "./sales-view";

export type ItemDraft = {
  product: Product;
  quantity: string;
  amount: string;
  lineServiceStatus: "delivered" | "pending";
};

export type ServiceMove = { item: Line; movement: "prepared" | "delivered"; quantity: string };
/** A whole line (quantity null) or some of its units. */
export type TransferMove = { item: Line; quantity: number | null };

/** Sales state: the local copy plus this member's pending operations, and the actions on it. */
export function useSales() {
  useRegisterSW();
  const { member, me, can, copy, pending, latest, loading, isOnline, record, sync, ...shared } =
    useBusiness();
  const [activeSalesLink, setActiveSalesLink] = useState<BusinessNavigationKey>(
    window.location.hash === "#mesas" ? "mesas" : "pedidos",
  );
  const [accountId, setAccountId] = useState("");
  const [selectedTableId, setSelectedTableId] = useState("");
  const [accountNameRequest, setAccountNameRequest] = useState<{ name: string } | null>(null);
  const [receiptAccountId, setReceiptAccountId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [working, setWorking] = useState(false);
  const view = useMemo(() => (copy ? salesView(copy, pending) : null), [copy, pending]);

  useEffect(() => {
    const updateActiveLink = () =>
      setActiveSalesLink(window.location.hash === "#mesas" ? "mesas" : "pedidos");
    window.addEventListener("hashchange", updateActiveLink);
    return () => window.removeEventListener("hashchange", updateActiveLink);
  }, []);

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
  const totalLabel = business ? formatMinorUnits(total, business.currency, business.locale) : "";
  const exactPaymentInput = minorUnitsInput(total, scale, decimalSeparator);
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
    setReceiptAccountId("");
  }

  function attendTableAccount(id: string) {
    if (id !== accountId) selectSalesAccount(id);
    requestAnimationFrame(() => document.getElementById("sales-current-account")?.focus());
  }

  function startTableAccount(tableId: string) {
    setSelectedTableId(tableId);
    document.getElementById("account-name")?.focus();
  }

  async function createAccount({
    name,
    serviceMode,
    tableId,
  }: {
    name: string;
    serviceMode: "counter" | "takeout";
    tableId?: string;
  }): Promise<Account | undefined> {
    if (!requirePedidosEnabled()) return;
    let created: Account | undefined;
    await perform(async () => {
      const table = tableId || selectedTableId || null;
      const id = await record("account.create", {
        name: name.trim(),
        mode: serviceMode,
        table_id: table,
      });
      if (!id) return;
      selectSalesAccount(id);
      setSelectedTableId(table ?? "");
      saved("Cuenta abierta.");
      const now = latest()!;
      created = salesView(now.copy, now.pending).accounts.find((account) => account.id === id);
    });
    return created;
  }

  async function renameAccount(id: string, name: string) {
    const next = name.trim();
    const account = accounts.find((entry) => entry.id === id);
    if (!requirePedidosEnabled() || !account || !next || next === account.name) return;
    await perform(async () => {
      await record("account.rename", { account_id: id, name: next });
    });
  }

  async function createTable(name: string) {
    let done = false;
    if (!copy) return false;
    await perform(async () => {
      const table = crypto.randomUUID();
      done = Boolean(
        await record("floor.save", {
          areas: copy.business.areas as [],
          tables: [
            {
              id: table,
              name: name.trim(),
              shape: "cuadrada",
              // Off the plan until someone places it.
              area: null as unknown as string,
              col: null as unknown as number,
              row: null as unknown as number,
            },
          ],
        }),
      );
      if (!done) return;
      setSelectedTableId(table);
      saved(`${name.trim()} creada.`);
    });
    return done;
  }

  async function cancelEmptyAccount(reason: string) {
    let done = false;
    if (!requirePedidosEnabled() || !accountId) return;
    await perform(async () => {
      done = Boolean(
        await record("account.cancel", { account_id: accountId, reason: reason.trim() }),
      );
      if (!done) return;
      setAccountId("");
      saved("Cuenta cancelada sin cobro.");
    });
    return done;
  }

  /** Adds lines to the selected account. Returns how many were saved, in the given order. */
  async function addItems(lines: ItemDraft[]) {
    if (!requirePedidosEnabled() || !accountId || selectedAccount?.status === "paid") return 0;
    const parsed: Operations["item.add"][] = [];
    for (const { product, quantity, amount, lineServiceStatus } of lines) {
      const line: Operations["item.add"] = {
        account_id: accountId,
        product_id: product.id,
        // The name and price the customer saw, even if the catalog changes before syncing.
        name: product.name,
        price: Number(product.price_minor_units),
        delivered:
          selectedAccount?.service_tracking_at_open === false
            ? paymentTiming !== "before_service"
            : lineServiceStatus === "delivered",
      };
      if (product.sale_mode === "quantity") {
        line.quantity = Number(quantity);
        if (!Number.isSafeInteger(line.quantity) || line.quantity < 1) {
          setError("Escribe una cantidad entera mayor que cero.");
          return 0;
        }
      } else {
        const value = parseMinorUnits(amount, scale, decimalSeparator);
        if (value === null || value <= ZERO) {
          setError("Escribe un importe válido.");
          return 0;
        }
        line.amount = Number(value);
      }
      if (paymentTiming === "before_service" && line.delivered) {
        setError("En este flujo primero se cobra y después se entrega.");
        return 0;
      }
      parsed.push(line);
    }
    let count = 0;
    await perform(async () => {
      const saving = parsed.map((data) => ({ type: "item.add" as const, data }));
      count = (await shared.recordAll(saving)).length;
      if (!count) return;
      saved(count === 1 ? "Producto agregado." : "Productos agregados.");
    });
    return count;
  }

  const addItem = async (line: ItemDraft) => (await addItems([line])) === 1;

  /** Marks lines of the selected account prepared or delivered, one movement per line. */
  async function markServiceMovements(moves: ServiceMove[]) {
    if (!requirePedidosEnabled() || !selectedAccount || !moves.length) return;
    for (const { item, movement, quantity } of moves) {
      if (item.sale_mode === "quantity" && !(Number.isSafeInteger(+quantity) && +quantity >= 1)) {
        setError("Escribe una cantidad entera mayor que cero.");
        return;
      }
      if (
        movement === "delivered" &&
        paymentTiming === "before_service" &&
        selectedAccount.status !== "paid"
      ) {
        setError("Cobra la cuenta antes de entregar los productos.");
        return;
      }
    }
    await perform(async () => {
      await shared.recordAll(
        moves.map(({ item, movement, quantity }) => ({
          type: movement === "prepared" ? ("item.prepare" as const) : ("item.deliver" as const),
          data: {
            account_item_id: item.id,
            quantity: item.sale_mode === "amount" ? undefined : Number(quantity),
          },
        })),
      );
    });
  }

  const markServiceMovement = (item: Line, movement: ServiceMove["movement"], quantity: string) =>
    markServiceMovements([{ item, movement, quantity }]);

  /**
   * Moves lines, whole or by units, from the selected account to another account of its table.
   * The destination is passed as an object so that an account opened a moment ago works too.
   */
  async function moveItems(moves: TransferMove[], destination: Account) {
    const now = latest();
    const source = now ? salesView(now.copy, now.pending) : undefined;
    // Opening the destination selected it; the lines still belong to the account they came from.
    const from = source?.accounts.find((account) =>
      source.items[account.id]?.some((line) => line.id === moves[0]?.item.id),
    );
    if (!requirePedidosEnabled() || !business || !from || !moves.length) return false;
    if (
      destination.id === from.id ||
      destination.status === "paid" ||
      !from.table_id ||
      destination.table_id !== from.table_id
    ) {
      setError("Elige otra cuenta abierta de la misma mesa.");
      return false;
    }
    let done = false;
    await perform(async () => {
      let amount = ZERO;
      for (const { item, quantity } of moves) {
        amount += allocateTransfer(
          item.sale_mode,
          item.quantity,
          BigInt(item.line_total_minor_units),
          quantity,
        ).movedAmount;
      }
      const moved = await shared.recordAll(
        moves.map(({ item, quantity }) => ({
          type: "item.move",
          data: {
            account_item_id: item.id,
            account_id: destination.id,
            quantity: quantity ?? undefined,
          },
        })),
      );
      if (!moved.length) return;
      selectSalesAccount(from.id);
      setNotice(
        `${formatMinorUnits(amount, business.currency, business.locale)} trasladados de ${from.name} a ${destination.name}.`,
      );
      done = true;
    });
    return done;
  }

  async function moveItem(item: Line, destinationId: string, quantity: string) {
    const destination = accounts.find((account) => account.id === destinationId);
    const units = item.sale_mode === "quantity" ? Number(quantity) : null;
    if (!destination) {
      setError("Elige otra cuenta abierta de la misma mesa.");
      return;
    }
    if (units !== null && !(Number.isSafeInteger(units) && units >= 1)) {
      setError("Indica una cantidad entera mayor que cero.");
      return;
    }
    const done = await moveItems([{ item, quantity: units }], destination);
    if (done) selectSalesAccount(destination.id);
    return done;
  }

  async function pay(received: string, via?: PaymentVia) {
    let done = false;
    const cash = view?.cash;
    if (!requirePedidosEnabled() || !accountId || !cash) return;
    if (
      paymentTiming === "after_service" &&
      items.some((item) => item.service_status === "pending")
    ) {
      setError("Entrega todos los productos antes de cobrar.");
      return;
    }
    if (via && !isOnline) {
      setError("Sin conexión solo se puede cobrar en efectivo.");
      return;
    }
    const receivedMinor =
      cashEntryMode === "exact" || via ? total : parseMinorUnits(received, scale, decimalSeparator);
    if (receivedMinor === null || receivedMinor < total) {
      setError("El efectivo recibido no cubre el total.");
      return;
    }
    await perform(async () => {
      done = Boolean(
        await record("payment.create", {
          account_id: accountId,
          cash_register_id: cash.id,
          method: via?.method ?? "efectivo",
          amount: Number(total),
          received: Number(receivedMinor),
          reference: via?.reference,
        }),
      );
      if (!done) return;
      setReceiptAccountId(accountId);
      if (!items.some((item) => item.service_status === "pending")) setAccountId("");
      saved("Cobro registrado.");
    });
    return done;
  }

  function continueFromReceipt() {
    if (!receipt) return;
    setSelectedTableId(receipt.account.table_id ?? "");
    setAccountNameRequest({ name: `${receipt.account.name} · continuación` });
    setNotice("Escribe y abre la nueva cuenta.");
  }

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
    accountId,
    accountNameRequest,
    accounts,
    activeSalesLink,
    addItem,
    addItems,
    attendTableAccount,
    business,
    cancelEmptyAccount,
    cash: view?.cash ?? null,
    cashEntryMode,
    cashSummary: view?.cashSummary ?? null,
    chooseTable: setSelectedTableId,
    continueFromReceipt,
    createAccount,
    createTable,
    ctx,
    startTableAccount,
    discard: shared.discard,
    error: error || shared.error,
    exactPaymentInput,
    isOnline,
    items,
    itemsByAccount: view?.items ?? {},
    loadReceipt: setReceiptAccountId,
    loading,
    markServiceMovement,
    markServiceMovements,
    member: me ? { email: me.email, permissions: me.permissions } : null,
    moveItem,
    moveItems,
    notice,
    paidAccounts: view?.paidAccounts ?? [],
    pay,
    payment,
    paymentTiming,
    pedidosEnabled,
    pendingSalesCount,
    products: view?.products ?? [],
    receipt,
    receiptAccountId,
    rejected,
    renameAccount,
    selectSalesAccount,
    selectedAccount,
    selectedTableId,
    syncSales: () =>
      perform(async () => {
        if (await sync()) setNotice("Sincronizado.");
      }),
    tables: view?.tables ?? [],
    totalLabel,
    underReview: view?.underReview ?? { payments: [], refunds: [] },
  };
}
