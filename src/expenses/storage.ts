import Dexie, { type Table } from "dexie";

export type StoredExpenseReceipt = { name: string; type: string; size: number; data: ArrayBuffer };
export type ExpenseDraft = {
  operationId: string;
  businessId: string;
  deviceId: string;
  actorId: string;
  amount: string;
  description: string;
  recordedAt: string;
  receipt: StoredExpenseReceipt | Blob | null;
  cashRegisterId: string | null;
  cashOperationId: string | null;
  status: "pending" | "sent";
};
const db = new Dexie("nomos-expenses");
db.version(1).stores({ operations: "&operationId,businessId,status,[businessId+status]" });
const operations: Table<ExpenseDraft, string> = db.table("operations");
export const expenseStorage = {
  put: (row: ExpenseDraft) => operations.put(row),
  list: (businessId: string) =>
    operations.where("businessId").equals(businessId).sortBy("recordedAt"),
  pending: (businessId: string) =>
    operations.where("[businessId+status]").equals([businessId, "pending"]).sortBy("recordedAt"),
  close: () => db.close(),
};
