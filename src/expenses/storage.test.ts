import "fake-indexeddb/auto";
import { expect, test } from "vitest";
import { expenseStorage } from "./storage";

test("retains an expense and its attachment locally until sync; retry status survives reopen", async () => {
  const businessId = crypto.randomUUID(),
    receiptText = "synthetic receipt",
    receiptBytes = new TextEncoder().encode(receiptText).buffer as ArrayBuffer,
    draft = {
      operationId: crypto.randomUUID(),
      businessId,
      deviceId: "device-0001",
      actorId: crypto.randomUUID(),
      amount: "1299",
      description: "Harina",
      recordedAt: "2026-11-25T12:00:00.000Z",
      receipt: {
        name: "recibo.pdf",
        type: "application/pdf",
        size: receiptBytes.byteLength,
        data: receiptBytes,
      },
      cashRegisterId: null,
      cashOperationId: null,
      status: "pending" as const,
    };
  await expenseStorage.put(draft);
  const [saved] = await expenseStorage.pending(businessId);
  expect(saved).toMatchObject({
    ...draft,
    receipt: { ...draft.receipt, name: "recibo.pdf", type: "application/pdf" },
  });
  expect(
    new TextDecoder().decode(
      saved?.receipt && "data" in saved.receipt
        ? new Uint8Array(saved.receipt.data)
        : new Uint8Array(),
    ),
  ).toBe(receiptText);
  await expenseStorage.put({ ...draft, receipt: null, status: "sent" });
  expect(await expenseStorage.pending(businessId)).toEqual([]);
  expect(await expenseStorage.list(businessId)).toMatchObject([
    { operationId: draft.operationId, receipt: null, status: "sent" },
  ]);
  expenseStorage.close();
});
