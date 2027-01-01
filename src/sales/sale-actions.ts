import { parseMinorUnits } from "@/business/money";
import type { NewOperation } from "@/sync/outbox";
import type { PaymentVia } from "./payment-methods";
import { linesFor, withoutTotal, type ItemDraft } from "./sale-lines";
import { ZERO, type Line } from "./sales-model";
import type { SalesCore } from "./use-sales-core";

export type ServiceMove = { item: Line; movement: "prepared" | "delivered"; quantity: string };

/** Adding products, serving them and charging them. */
export function saleActions(core: SalesCore) {
  const {
    view,
    business,
    selectedAccount,
    items,
    timingOf,
    paymentTiming,
    cashEntryMode,
    decimalSeparator,
    scale,
    total,
    perform,
    requirePedidosEnabled,
    selectSalesAccount,
    accountId,
    setAccountId,
    setChargedId,
    setError,
    isOnline,
    record,
    shared,
  } = core;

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
      { scale, decimalSeparator },
    );
    if (typeof parsed === "string") {
      setError(parsed);
      return false;
    }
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
    const parsed = linesFor(account, lines, timing, tracking, { scale, decimalSeparator });
    if (typeof parsed === "string") {
      setError(parsed);
      return false;
    }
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

  return { addItems, sellDirect, markServiceMovement, markServiceMovements, pay };
}
