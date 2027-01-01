import Dexie, { type Table } from "dexie";

export type SaleProduct = {
  id: string;
  name: string;
  price_minor_units: string;
  sale_mode: "quantity" | "amount";
};
export type SalesCapacity = {
  product_id: string;
  available_quantity: number;
  reserved_quantity: number;
  quantity_on_hand: number;
  recipe_id?: string | null;
  recipe_version?: number | null;
};
export type SaleItem = {
  id: string;
  product_name: string;
  sale_mode: string;
  quantity: number | null;
  unit_price_minor_units?: string;
  line_total_minor_units: string;
  service_status: string;
  ready_quantity?: number;
  delivered_quantity?: number;
  serverId?: string;
};
export type SaleAccount = {
  id: string;
  name: string;
  service_mode: "counter" | "takeout";
  cash_entry_mode_at_open: "exact" | "received";
  payment_timing_at_open?: "before_service" | "after_service";
  service_tracking_at_open?: boolean;
  status?: "open" | "paid" | "cancelled";
  table_id?: string | null;
  service_status?: string;
  linked_from?: string | null;
  created_at: string;
  serverId?: string;
};
export type SaleTable = {
  id: string;
  name: string;
  status: "available" | "occupied";
  /** Floor layout. Absent in copies saved before it existed. */
  area?: string | null;
  kind?: "redonda" | "cuadrada" | "rectangular" | "rectangular4" | "sofa" | "alta";
  grid_col?: number | null;
  grid_row?: number | null;
};
export type SaleTransfer = {
  operation_id: string;
  source_account_id: string;
  source_account_name: string;
  destination_account_id: string;
  destination_account_name: string;
  source_item_id: string;
  destination_item_id: string;
  quantity: number | null;
  amount_minor_units: string;
  created_at: string;
  status?: "pending" | "sent";
};
export type SaleCash = { id: string; opening_amount_minor_units: string };
export type SaleReceipt = {
  business: { name: string; currency: string; locale: string };
  account: {
    id: string;
    name: string;
    table_id?: string | null;
    status?: "open" | "paid" | "cancelled";
    service_status?: string;
    payment_timing_at_open?: "before_service" | "after_service";
    service_tracking_at_open?: boolean;
    cash_entry_mode_at_open?: "exact" | "received";
  };
  items: SaleItem[];
  payment: {
    id: string;
    total_minor_units: string;
    received_minor_units: string;
    change_minor_units: string;
    created_at: string;
    method?: string;
    reference?: string;
  };
  issuer: string;
  paidAt: string;
  reissuedAt: string;
  syncStatus?: "pending" | "sent";
  refunds?: Array<{
    id: string;
    amount_minor_units: string;
    reason: string;
    recorded_at: string;
    created_at: string;
    actor: string;
    permission: string;
    device_id: string;
    needs_review: boolean;
  }>;
  refundItems?: Array<{
    refund_id: string;
    item_id: string;
    quantity: number | null;
    amount_minor_units: string;
  }>;
  corrections?: Array<{
    received_minor_units: string;
    reason: string;
    recorded_at: string;
    created_at: string;
    actor: string;
    permission: string;
    device_id: string;
  }>;
  cancellations?: Array<{
    id: string;
    item_id: string;
    reason: string;
    recorded_at: string;
    created_at: string;
    actor: string;
    permission: string;
    device_id: string;
  }>;
};
export type SalesSnapshot = {
  businessId: string;
  cash: SaleCash | null;
  products: SaleProduct[];
  capacities?: SalesCapacity[];
  tables: SaleTable[];
  accounts: SaleAccount[];
  paidAccounts: {
    id: string;
    name: string;
    paid_at: string;
    table_id?: string | null;
    serverId?: string;
  }[];
  items: Record<string, SaleItem[]>;
  transfers: SaleTransfer[];
  accountIds: Record<string, string>;
  paymentIds: Record<string, string>;
  receipts: Record<string, SaleReceipt>;
};
export type SalesOperation = {
  operationId: string;
  businessId: string;
  deviceId: string;
  authorizationId?: string;
  actorId: string;
  kind:
    | "account"
    | "rename"
    | "item"
    | "move_item"
    | "payment"
    | "prepared"
    | "delivery"
    | "cancel"
    | "refund"
    | "correction"
    | "cancel_item"
    | "cash_movement";
  payload: Record<string, string | number | boolean | null>;
  createdAt: string;
  status: "pending" | "sent" | "failed" | "review" | "rejected" | "resolved";
  error?: string;
};

const db = new Dexie("nomos-sales");
db.version(1).stores({
  snapshots: "&businessId",
  operations: "&operationId,businessId,status,createdAt,[businessId+status]",
});
const snapshots: Table<SalesSnapshot, string> = db.table("snapshots");
const operations: Table<SalesOperation, string> = db.table("operations");

export const salesStorage = {
  readSnapshot(businessId: string) {
    return snapshots.get(businessId);
  },
  writeSnapshot(snapshot: SalesSnapshot) {
    return snapshots.put(snapshot);
  },
  enqueue(operation: SalesOperation) {
    return operations.add(operation);
  },
  async pending(businessId: string) {
    return operations
      .where("[businessId+status]")
      .anyOf([
        [businessId, "pending"],
        [businessId, "failed"],
        [businessId, "review"],
      ])
      .sortBy("createdAt");
  },
  all(businessId: string) {
    return operations.where("businessId").equals(businessId).toArray();
  },
  operation(operationId: string) {
    return operations.get(operationId);
  },
  updateOperation(
    operationId: string,
    update: Partial<Pick<SalesOperation, "status" | "error" | "payload">>,
  ) {
    return operations.update(operationId, update);
  },
  close() {
    db.close();
  },
};
