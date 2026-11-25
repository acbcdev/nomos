import Dexie, { type Table } from 'dexie'

export type LocalRecord = { id: string; operationId: string; label: string }

/** Synthetic viability records only; the business schema belongs to later tickets. */
export function createLocalStore(name = 'nomos-local') {
  const db = new Dexie(name)
  db.version(1).stores({ records: 'id', pending: 'operationId' })
  const records: Table<LocalRecord, string> = db.table('records')
  const pending: Table<LocalRecord, string> = db.table('pending')

  return {
    async save(record: LocalRecord) {
      await db.transaction('rw', records, pending, async () => {
        await records.add(record)
        await pending.add(record)
      })
    },
    read() {
      return db.transaction('r', records, pending, async () => ({
        records: await records.toArray(),
        pending: await pending.toArray(),
      }))
    },
    close() { db.close() },
  }
}
