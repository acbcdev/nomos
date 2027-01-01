import Dexie, { type Table } from "dexie";
import type { ReadClient } from "./read-business";

/** The file of an expense recorded here, until the business storage has it. */
type WaitingReceipt = {
  /** The expense, which is also the operation that records it. */
  id: string;
  businessId: string;
  userId: string;
  name: string;
  type: string;
  data: ArrayBuffer;
};

const db = new Dexie("nomos-receipts");
db.version(1).stores({ files: "&id,[businessId+userId]" });
const files: Table<WaitingReceipt, string> = db.table("files");

const blobOf = (file: WaitingReceipt) => new Blob([file.data], { type: file.type });
const own = (businessId: string, userId: string) =>
  files.where("[businessId+userId]").equals([businessId, userId]);

/** Where the server expects the receipt of an expense. */
export const receiptPath = (businessId: string, id: string) => `${businessId}/${id}`;

export const receipts = {
  async keep(id: string, businessId: string, userId: string, file: File) {
    const data = await file.arrayBuffer();
    await files.put({ id, businessId, userId, name: file.name, type: file.type, data });
  },
  /** File names still on this device, by expense. */
  async waiting(businessId: string, userId: string): Promise<ReadonlyMap<string, string>> {
    return new Map((await own(businessId, userId).toArray()).map(({ id, name }) => [id, name]));
  },
  async open(id: string) {
    const file = await files.get(id);
    return file ? blobOf(file) : null;
  },
  forget: (id: string) => files.delete(id),
  /**
   * Uploads the files whose expense the server already has; `held` are the ones it does not.
   * One that fails stays here for the next time: it never stops the business from syncing.
   */
  async send(client: ReadClient, businessId: string, userId: string, held: string[]) {
    for (const file of await own(businessId, userId).toArray()) {
      if (held.includes(file.id)) continue;
      const { error } = await client.storage
        .from("business-files")
        .upload(receiptPath(businessId, file.id), blobOf(file), { upsert: true });
      if (!error) await files.delete(file.id);
    }
  },
};
