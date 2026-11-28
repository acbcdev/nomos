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
