import "fake-indexeddb/auto";
import { expect, test } from "vitest";
import { salesStorage } from "./storage";

test("conserva la copia de ventas y el orden de operaciones tras reabrir la base local", async () => {
  const businessId = crypto.randomUUID();
  const snapshot = {
    businessId,
    cash: { id: "caja", opening_amount_minor_units: "1000" },
    products: [],
    tables: [],
    accounts: [],
    paidAccounts: [],
    items: {},
    transfers: [],
    accountIds: {},
    paymentIds: {},
    receipts: {},
  };
  const first = {
    operationId: crypto.randomUUID(),
    businessId,
    deviceId: "device-0001",
    actorId: crypto.randomUUID(),
    kind: "account" as const,
    payload: { name: "Mostrador" },
    createdAt: "2026-01-01T00:00:00.000Z",
    status: "pending" as const,
  };
  const second = {
    ...first,
    operationId: crypto.randomUUID(),
    kind: "payment" as const,
    payload: { accountId: "local-account", received: "2000" },
    createdAt: "2026-01-01T00:00:01.000Z",
  };
  await salesStorage.writeSnapshot(snapshot);
  await salesStorage.enqueue(first);
  await salesStorage.enqueue(second);
  expect(await salesStorage.readSnapshot(businessId)).toEqual(snapshot);
  expect((await salesStorage.pending(businessId)).map(({ operationId }) => operationId)).toEqual([
    first.operationId,
    second.operationId,
  ]);
  await salesStorage.updateOperation(first.operationId, {
    status: "failed",
    error: "respuesta perdida",
  });
  expect((await salesStorage.pending(businessId))[0]).toMatchObject({
    operationId: first.operationId,
    status: "failed",
  });
  salesStorage.close();
});
