import { formatMinorUnits } from "@/business/money";
import { allocateTransfer } from "./allocation";
import { ZERO, type Account, type Line } from "./sales-model";
import { salesView } from "./sales-view";
import type { SalesCore } from "./use-sales-core";

/** A whole line (quantity null) or some of its units. */
export type TransferMove = { item: Line; quantity: number | null };

/** Opening, renaming and cancelling accounts, and moving lines between them. */
export function accountActions(core: SalesCore) {
  const {
    business,
    accounts,
    receipt,
    perform,
    saved,
    requirePedidosEnabled,
    selectSalesAccount,
    accountId,
    setAccountId,
    setReceiptAccountId,
    setError,
    setNotice,
    latest,
    record,
    shared,
  } = core;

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

  return { createAccount, renameAccount, cancelEmptyAccount, moveItems, continueFromReceipt };
}
