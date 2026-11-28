import Dexie, { type Table } from "dexie";
import type { InventoryUnit } from "./units";

export type InventoryItemSnapshot = {
  id: string;
  name: string;
  item_kind: string;
  base_unit: InventoryUnit;
  quantity_on_hand: number;
  product_id: string | null;
  active: boolean;
};
export type InventoryDraft = {
  operationId: string;
  businessId: string;
  deviceId: string;
  actorId: string;
  itemId: string;
  movementKind: "purchase" | "manual_entry";
  quantity: number | null;
  unit: InventoryUnit | null;
  packageCount: number | null;
  packageContent: number | null;
  packageUnit: InventoryUnit | null;
  amount: string | null;
  recordedAt: string;
  status: "pending" | "sent";
};
type Snapshot = { businessId: string; items: InventoryItemSnapshot[] };
const db = new Dexie("nomos-inventory");
db.version(1).stores({
  snapshots: "&businessId",
  operations: "&operationId,businessId,status,[businessId+status]",
});
const snapshots: Table<Snapshot, string> = db.table("snapshots"),
  operations: Table<InventoryDraft, string> = db.table("operations");
export const inventoryStorage = {
  read: (businessId: string) => snapshots.get(businessId),
  save: (snapshot: Snapshot) => snapshots.put(snapshot),
  put: (row: InventoryDraft) => operations.put(row),
  list: (businessId: string) =>
    operations.where("businessId").equals(businessId).sortBy("recordedAt"),
  pending: (businessId: string) =>
    operations.where("[businessId+status]").equals([businessId, "pending"]).sortBy("recordedAt"),
  close: () => db.close(),
};
