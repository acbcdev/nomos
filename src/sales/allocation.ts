import type { Line } from "./sales-model";
import type { SaleTransfer } from "./storage";

export function allocateTransfer(
  saleMode: string,
  quantity: number | null,
  amount: bigint,
  requestedQuantity: number | null,
) {
  if (saleMode === "amount") {
    if (requestedQuantity !== null)
      throw new Error("La venta por importe se traslada como línea completa.");
    return { movedAmount: amount, remainingAmount: 0n, remainingQuantity: null };
  }
  if (
    quantity === null ||
    requestedQuantity === null ||
    !Number.isSafeInteger(requestedQuantity) ||
    requestedQuantity < 1 ||
    requestedQuantity > quantity
  ) {
    throw new Error("Indica una cantidad válida para el traslado.");
  }
  const movedAmount =
    requestedQuantity === quantity
      ? amount
      : (amount * BigInt(requestedQuantity)) / BigInt(quantity);
  return {
    movedAmount,
    remainingAmount: amount - movedAmount,
    remainingQuantity: quantity - requestedQuantity,
  };
}

/**
 * Splits the served units of a line, as the server does: ready and delivered are disjoint, so they
 * are rounded together and neither side ends with more units than its quantity.
 */
export function splitService(quantity: number, ready: number, delivered: number, moved: number) {
  const movedDelivered = Math.floor((delivered * moved) / quantity);
  const movedReady = Math.floor(((ready + delivered) * moved) / quantity) - movedDelivered;
  return {
    moved: { ready: movedReady, delivered: movedDelivered },
    remaining: { ready: ready - movedReady, delivered: delivered - movedDelivered },
  };
}

/** The two lines a transfer leaves; a whole line moves as it is and nothing remains. */
export function splitLine(
  item: Line,
  allocation: ReturnType<typeof allocateTransfer>,
  quantity: number | null,
  newId: string,
): { moved: Line; remaining: Line | null } {
  if (item.sale_mode === "amount" || !allocation.remainingQuantity)
    return { moved: item, remaining: null };
  const service = splitService(
    item.quantity!,
    item.ready_quantity ?? 0,
    item.delivered_quantity ?? (item.service_status === "delivered" ? item.quantity! : 0),
    quantity!,
  );
  const part = (units: number, amount: bigint, served: { ready: number; delivered: number }) => ({
    ...item,
    quantity: units,
    line_total_minor_units: amount.toString(),
    ready_quantity: served.ready,
    delivered_quantity: served.delivered,
    service_status: served.delivered >= units ? "delivered" : "pending",
  });
  return {
    moved: {
      ...part(quantity!, allocation.movedAmount, service.moved),
      id: newId,
      serverId: undefined,
    },
    remaining: part(allocation.remainingQuantity, allocation.remainingAmount, service.remaining),
  };
}

export type TransferState = { remaining: Line[]; received: Line[]; transfers: SaleTransfer[] };

/** What a transfer queued offline does to both accounts and to the transfer history. */
export function applyTransfer(
  state: TransferState,
  move: { item: Line; quantity: number | null; allocation: ReturnType<typeof allocateTransfer> },
  source: { id: string; name: string },
  destination: { id: string; name: string },
  operationId: string,
): TransferState {
  const { item, quantity, allocation } = move;
  const split = splitLine(item, allocation, quantity, operationId);
  return {
    remaining: state.remaining.flatMap((line) =>
      line.id !== item.id ? [line] : split.remaining ? [split.remaining] : [],
    ),
    received: [...state.received, split.moved],
    transfers: [
      {
        operation_id: operationId,
        source_account_id: source.id,
        source_account_name: source.name,
        destination_account_id: destination.id,
        destination_account_name: destination.name,
        source_item_id: item.id,
        destination_item_id: split.moved.id,
        quantity,
        amount_minor_units: allocation.movedAmount.toString(),
        created_at: new Date().toISOString(),
        status: "pending",
      },
      ...state.transfers,
    ],
  };
}
