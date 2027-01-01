import { useMemo, useState } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";
import {
  currencyScale,
  decimalSeparator as localeDecimalSeparator,
  formatMinorUnits,
  parseMinorUnits,
} from "@/business/money";
import type { NewOperation, Operations } from "@/sync/outbox";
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
  type Account,
  type Line,
  type Product,
  type SalesContext,
} from "./sales-model";
import { salesView } from "./sales-view";

/** A product chosen and not saved yet; `amount` is the typed text of a sale by amount. */
export type ItemDraft = { product: Product; quantity: number; amount: string };

export type ServiceMove = { item: Line; movement: "prepared" | "delivered"; quantity: string };
/** A whole line (quantity null) or some of its units. */
export type TransferMove = { item: Line; quantity: number | null };

const withoutTotal = ({
  id,
  type,
  data,
}: {
  id: string;
  type: "item.add";
  data: Operations["item.add"];
}) => ({
  id,
  type,
  data,
});

/** Sales state: the local copy plus this member's pending operations, and the actions on it. */
export function useSales() {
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
      const id = await record("account.create", {
        name: name.trim(),
        mode: serviceMode,
        table_id: tableId ?? null,
      });
      if (!id) return;
      selectSalesAccount(id);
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

  /** The operations that add these lines to an account, or null after saying what is wrong. */
  function linesFor(
    account: string,
    lines: ItemDraft[],
    timing: "before_service" | "after_service",
    tracking: boolean,
  ) {
    const parsed: { id: string; type: "item.add"; data: Operations["item.add"]; total: bigint }[] =
      [];
    for (const { product, quantity, amount } of lines) {
      const price = BigInt(product.price_minor_units);
      const data: Operations["item.add"] = {
        account_id: account,
        product_id: product.id,
        // The name and price the customer saw, even if the catalog changes before syncing.
        name: product.name,
        price: Number(price),
        // Nobody marks deliveries when the business does not track them.
        delivered: !tracking && timing === "after_service",
      };
      let total: bigint;
      if (product.sale_mode === "quantity") {
        if (!Number.isSafeInteger(quantity) || quantity < 1) {
          setError("Escribe una cantidad entera mayor que cero.");
          return null;
        }
        data.quantity = quantity;
        total = price * BigInt(quantity);
      } else {
        const value = parseMinorUnits(amount, scale, decimalSeparator);
        if (value === null || value <= ZERO) {
          setError(`Escribe un importe válido para ${product.name}.`);
          return null;
        }
        data.amount = Number(value);
        total = value;
      }
      parsed.push({ id: crypto.randomUUID(), type: "item.add", data, total });
    }
    return parsed;
  }

  /** Adds lines to the selected account, or to a new one on `table` opened with them. */
  async function addItems(lines: ItemDraft[], table?: { id: string | null; name: string }) {
    if (!requirePedidosEnabled() || !business || !lines.length) return false;
    if (!table && (!accountId || selectedAccount?.status === "paid")) return false;
    const mode = table && !table.id ? "takeout" : "counter";
    const target = table ? crypto.randomUUID() : accountId;
    const parsed = linesFor(
      target,
      lines,
      table ? business[`${mode}_payment_timing`] : paymentTiming,
      table
        ? business[`${mode}_service_tracking`]
        : selectedAccount?.service_tracking_at_open !== false,
    );
    if (!parsed) return false;
    const open: NewOperation[] = table
      ? [
          {
            id: target,
            type: "account.create",
            data: { name: table.name, mode, table_id: table.id },
          },
        ]
      : [];
    await perform(async () => {
      await shared.recordAll([...open, ...parsed.map(withoutTotal)]);
      if (table) selectSalesAccount(target);
    });
    return true;
  }

  /** A ticket charged on the spot: account, lines and payment are saved together or not at all. */
  async function sellDirect(lines: ItemDraft[], received: string, via?: PaymentVia) {
    const cash = view?.cash;
    if (!requirePedidosEnabled() || !business || !cash || !lines.length) return false;
    if (via && !isOnline) {
      setError("Sin conexión solo se puede cobrar en efectivo.");
      return false;
    }
    const timing = business.counter_payment_timing;
    const tracking = business.counter_service_tracking;
    const account = crypto.randomUUID();
    const parsed = linesFor(account, lines, timing, tracking);
    if (!parsed) return false;
    const due = parsed.reduce((sum, line) => sum + line.total, ZERO);
    const paid =
      via || business.cash_entry_mode === "exact"
        ? due
        : parseMinorUnits(received, scale, decimalSeparator);
    if (paid === null || paid < due) {
      setError("El efectivo recibido no cubre el total.");
      return false;
    }
    // What is paid before it is prepared waits in the queue; the rest leaves with the customer.
    const handed = timing === "after_service";
    await perform(async () => {
      await shared.recordAll([
        {
          id: account,
          type: "account.create",
          data: { name: "Venta directa", mode: "counter" },
        },
        ...parsed
          .map(withoutTotal)
          .map((line) => ({ ...line, data: { ...line.data, delivered: handed } })),
        {
          type: "payment.create",
          data: {
            account_id: account,
            cash_register_id: cash.id,
            method: via?.method ?? "efectivo",
            amount: Number(due),
            received: Number(paid),
            reference: via?.reference,
          },
        },
        ...(!handed && !tracking
          ? parsed.map((line) => ({
              type: "item.deliver" as const,
              data: { account_item_id: line.id },
            }))
          : []),
      ]);
      setAccountId("");
      setChargedId(account);
    });
    return true;
  }

  /** Marks lines of an account, the selected one by default, prepared or delivered. */
  async function markServiceMovements(moves: ServiceMove[], account = selectedAccount) {
    if (!requirePedidosEnabled() || !account || !moves.length) return;
    for (const { item, movement, quantity } of moves) {
      if (item.sale_mode === "quantity" && !(Number.isSafeInteger(+quantity) && +quantity >= 1)) {
        setError("Escribe una cantidad entera mayor que cero.");
        return;
      }
      if (
        movement === "delivered" &&
        timingOf(account) === "before_service" &&
        account.status !== "paid"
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
      setChargedId(accountId);
      if (!items.some((item) => item.service_status === "pending")) setAccountId("");
    });
    return done;
  }

  /** Another account for whoever already paid and orders again. */
  async function continueFromReceipt() {
    if (!receipt) return;
    const { name, table_id: tableId } = receipt.account;
    setReceiptAccountId("");
    await createAccount({
      name: `${name} · continuación`.slice(0, 120),
      serviceMode: tableId ? "counter" : "takeout",
      tableId: tableId ?? undefined,
    });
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
    accounts,
    addItems,
    business,
    cancelEmptyAccount,
    cash: view?.cash ?? null,
    cashEntryMode,
    cashSummary: view?.cashSummary ?? null,
    charged: view?.receipts[chargedId] ?? null,
    continueFromReceipt,
    createAccount,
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
    markServiceMovement,
    markServiceMovements,
    member: me ? { email: me.email, permissions: me.permissions } : null,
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
    receipts: view?.receipts ?? {},
    rejected,
    renameAccount,
    selectSalesAccount,
    selectedAccount,
    sellDirect,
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
