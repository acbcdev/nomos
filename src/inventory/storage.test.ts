import "fake-indexeddb/auto";
import { expect, test } from "vitest";
import { inventoryStorage } from "./storage";

test("retains inventory items and pending entries for explicit synchronization", async () => {
  const businessId = crypto.randomUUID(),
    item = {
      id: crypto.randomUUID(),
      name: "Harina",
      item_kind: "ingredient",
      base_unit: "g" as const,
      quantity_on_hand: 0,
      product_id: null,
      active: true,
    };
  const draft = {
    operationId: crypto.randomUUID(),
    businessId,
    deviceId: "device-0001",
    actorId: crypto.randomUUID(),
    itemId: item.id,
    movementKind: "purchase" as const,
    quantity: null,
    unit: null,
    packageCount: 2,
    packageContent: null,
    packageUnit: null,
    amount: null,
    recordedAt: "2026-11-25T12:00:00.000Z",
    status: "pending" as const,
  };
  await inventoryStorage.save({ businessId, items: [item] });
  await inventoryStorage.put(draft);
  expect(await inventoryStorage.read(businessId)).toEqual({ businessId, items: [item] });
  expect(await inventoryStorage.pending(businessId)).toEqual([draft]);
  await inventoryStorage.put({ ...draft, status: "sent" });
  expect(await inventoryStorage.pending(businessId)).toEqual([]);
  inventoryStorage.close();
});
