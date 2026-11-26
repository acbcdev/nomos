import Dexie, { type Table } from 'dexie'

export type SaleProduct = { id: string; name: string; price_minor_units: string; sale_mode: 'quantity'|'amount' }
export type SaleItem = { id: string; product_name: string; sale_mode: string; quantity: number|null; line_total_minor_units: string; service_status: string; serverId?: string }
export type SaleAccount = { id: string; name: string; service_mode: 'counter'|'takeout'; cash_entry_mode_at_open: 'exact'|'received'; payment_timing_at_open?:'before_service'|'after_service'; status?:'open'|'paid'; created_at: string; serverId?: string }
export type SaleCash = { id: string; opening_amount_minor_units: string }
export type SaleReceipt = { business: {name:string;currency:string;locale:string}; account:{id:string;name:string}; items:SaleItem[]; payment:{id:string;total_minor_units:string;received_minor_units:string;change_minor_units:string;created_at:string}; issuer:string; paidAt:string; reissuedAt:string; syncStatus?:'pending'|'sent'; refunds?:Array<{id:string;amount_minor_units:string;reason:string;recorded_at:string;created_at:string;actor:string;permission:string;device_id:string;needs_review:boolean}>; refundItems?:Array<{refund_id:string;item_id:string;quantity:number|null;amount_minor_units:string}>; corrections?:Array<{received_minor_units:string;reason:string;recorded_at:string;created_at:string;actor:string;permission:string;device_id:string}>; cancellations?:Array<{id:string;item_id:string;reason:string;recorded_at:string;created_at:string;actor:string;permission:string;device_id:string}> }
export type SalesSnapshot = { businessId: string; cash: SaleCash|null; products: SaleProduct[]; accounts: SaleAccount[]; paidAccounts: {id:string;name:string;paid_at:string;serverId?:string}[]; items: Record<string,SaleItem[]>; accountIds: Record<string,string>; paymentIds:Record<string,string>; receipts: Record<string,SaleReceipt> }
export type SalesOperation = {
  operationId: string
  businessId: string
  deviceId: string
  actorId: string
  kind: 'account'|'item'|'payment'|'delivery'|'cancel'|'refund'|'correction'|'cancel_item'|'cash_movement'
  payload: Record<string, string|number|boolean|null>
  createdAt: string
  status: 'pending'|'sent'|'failed'
  error?: string
}

const db = new Dexie('nomos-sales')
db.version(1).stores({ snapshots: '&businessId', operations: '&operationId,businessId,status,createdAt,[businessId+status]' })
const snapshots: Table<SalesSnapshot,string> = db.table('snapshots')
const operations: Table<SalesOperation,string> = db.table('operations')

export const salesStorage = {
  readSnapshot(businessId:string) { return snapshots.get(businessId) },
  writeSnapshot(snapshot:SalesSnapshot) { return snapshots.put(snapshot) },
  enqueue(operation:SalesOperation) { return operations.add(operation) },
  async pending(businessId:string) {
    return operations.where('[businessId+status]').anyOf([[businessId,'pending'],[businessId,'failed']]).sortBy('createdAt')
  },
  updateOperation(operationId:string,update:Partial<Pick<SalesOperation,'status'|'error'>>) {
    return operations.update(operationId,update)
  },
  close() { db.close() },
}
