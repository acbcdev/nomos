import Dexie, { type Table } from "dexie";

export type LocalRecord = {
  id: string;
  operationId: string;
  label: string;
  businessId?: string;
  originDeviceId?: string;
  authorUserId?: string;
  createdAt?: string;
  attachment?: Blob | { data: ArrayBuffer; type: string };
  attachmentPath?: string;
  status?: "pending" | "sent" | "failed";
  error?: string;
};

/** Synthetic viability records only; the business schema belongs to later tickets. */
export function createLocalStore(name = "nomos-local") {
  const db = new Dexie(name);
  db.version(1).stores({ records: "id", pending: "operationId" });
  db.version(2).stores({ records: "id, operationId", pending: "operationId" });
  const records: Table<LocalRecord, string> = db.table("records");
  const pending: Table<LocalRecord, string> = db.table("pending");

  return {
    async save(record: LocalRecord) {
      const saved = { ...record, status: record.status ?? ("pending" as const) };
      await db.transaction("rw", records, pending, async () => {
        await records.add(saved);
        await pending.add(saved);
      });
    },
    async updatePending(
      operationId: string,
      update: Partial<Pick<LocalRecord, "status" | "error" | "attachmentPath">>,
    ) {
      await db.transaction("rw", records, pending, async () => {
        const operation = await pending.get(operationId);
        if (!operation) return;
        const updated = { ...operation, ...update };
        await pending.put(updated);
        await records.update(operation.id, update);
      });
    },
    async mergeRemote(remote: LocalRecord[]) {
      await db.transaction("rw", records, pending, async () => {
        for (const record of remote) {
          const local = await records.where("operationId").equals(record.operationId).first();
          if (local) {
            await records.update(local.id, { ...record, id: local.id, status: local.status });
          } else {
            await records.add({ ...record, status: "sent" });
          }
        }
      });
    },
    read() {
      return db.transaction("r", records, pending, async () => ({
        records: await records.toArray(),
        pending: await pending.toArray(),
      }));
    },
    close() {
      db.close();
    },
  };
}
