import type { Permission } from "@/business/permissions";
import type { Operations } from "@/sync/outbox";
import type { FloorArea } from "@/business/business-types";
import type { SaleReceipt, SaleTable, SalesSnapshot } from "./storage";
// React Compiler cannot lower BigInt literals inside components.
export const ZERO = 0n;

export type CashEntryMode = "exact" | "received";
export type Business = {
  id: string;
  /** Shape of each area on the floor plan; missing in older offline copies. */
  floor_areas?: FloorArea[];
  name: string;
  currency: string;
  locale: string;
  accent?: string;
  enabled_modules: string[];
  cash_entry_mode: CashEntryMode;
  counter_payment_timing: "before_service" | "after_service";
  takeout_payment_timing: "before_service" | "after_service";
  refund_mode: "disabled" | "total_only" | "total_and_items";
  counter_service_tracking: boolean;
  takeout_service_tracking: boolean;
};
export type Product = {
  id: string;
  name: string;
  price_minor_units: string;
  sale_mode: "quantity" | "amount";
  category?: string | null;
};
export type Account = {
  id: string;
  name: string;
  service_mode: "counter" | "takeout";
  cash_entry_mode_at_open: CashEntryMode;
  payment_timing_at_open?: "before_service" | "after_service";
  service_tracking_at_open?: boolean;
  status?: "open" | "paid" | "cancelled";
  table_id?: string | null;
  service_status?: string;
  linked_from?: string | null;
  created_at: string;
  serverId?: string;
};
export type PaidAccount = {
  id: string;
  name: string;
  paid_at: string;
  table_id?: string | null;
  serverId?: string;
};
export type BusinessTable = SaleTable;
export type Line = {
  id: string;
  product_id?: string;
  product_name: string;
  sale_mode: string;
  quantity: number | null;
  unit_price_minor_units?: string;
  line_total_minor_units: string;
  service_status: string;
  ready_quantity?: number;
  delivered_quantity?: number;
  created_device_id?: string | null;
  serverId?: string;
};
export type CashRegister = {
  id: string;
  business_id: string;
  opening_amount_minor_units: string;
  opened_at: string;
  participating_device_ids: string[];
  closed_at: string | null;
  expected_amount_minor_units: string | null;
  counted_amount_minor_units: string | null;
  difference_minor_units: string | null;
  review_status: string;
  unresolved_device_ids: string[];
  closure_review_reason: string | null;
  status: string;
};
export type ParticipantDevice = { device_id: string; name: string; expires_at: string };
export type CashSummary = {
  register: CashRegister;
  expected_amount_minor_units: string;
  time_review_pending: boolean;
  refund_review_pending: boolean;
  /** Paid from this drawer in Gastos; they are not among the movements. */
  expenses_minor_units?: string;
  /** Charged by methods other than cash; that money is not in the drawer. */
  collected_by_method?: Record<string, string>;
  participants: Array<{
    device_id: string;
    name: string | null;
    finished_at: string | null;
    status: string | null;
  }>;
  movements: Array<{
    direction: "in" | "out";
    amount_minor_units: string;
    reason: string;
    created_at: string;
    recorded_at: string;
    created_by: string;
    device_id: string;
    actor: string;
    permission: string;
  }>;
};
export type PendingCashReview = {
  register_id: string;
  closed_at: string;
  expected_amount_minor_units: string;
  counted_amount_minor_units: string;
  difference_minor_units: string;
  unresolved_device_ids: string[];
  reason: string;
};
export type CashReviewHistory = {
  register_id: string;
  outcome: string;
  reason: string;
  reviewed_by: string;
  permission: string;
  reviewed_at: string;
};
export type TimeReview = {
  source: string;
  operation_id: string;
  recorded_at: string;
  received_at: string;
  operational_day: string;
  actor: string;
  device_id: string;
};
export type TimeReviewHistory = {
  source: string;
  operation_id: string;
  previous_recorded_at: string;
  corrected_recorded_at: string | null;
  decision: string;
  reason: string;
  permission: string;
  reviewed_by: string;
  reviewed_at: string;
};
export type RefundReview = {
  payment_id: string;
  account_name: string;
  refunds: Array<{
    operation_id: string;
    refund_id: string;
    amount_minor_units: string;
    reason: string;
    device_id: string;
    actor: string;
    recorded_at: string;
    received_at: string;
    excluded_as_duplicate: boolean;
  }>;
  outcome: string | null;
  reason: string | null;
};
export type RefundReviewHistory = {
  payment_id: string;
  outcome: string;
  duplicate_refund_id: string | null;
  reason: string;
  reviewed_by: string;
  permission: string;
  reviewed_at: string;
};
export type AccountPaymentConflict = {
  operation_id: string;
  account_id: string;
  account_name: string;
  table_id: string | null;
  payment_id: string;
  account_total_minor_units: string;
  received_minor_units: string;
  method?: string;
  reference?: string;
  device_id: string;
  actor: string;
  created_at: string;
  status: "pending" | "resolved";
  outcome: "duplicate" | "two_collections" | null;
  reason: string | null;
};
export type UnverifiedOperationReview = {
  operation_id: string;
  device_id: string;
  device_name: string | null;
  actor: string;
  source: string;
  payload: Record<string, string | number | boolean | null>;
  recorded_at: string;
  received_at: string;
  status: string;
  review_reason: string | null;
};
export type UnverifiedOperationHistory = {
  operation_id: string;
  source: string;
  decision: string;
  reason: string;
  reviewed_by: string;
  permission: string;
  reviewed_at: string;
};
export type Receipt = SaleReceipt;

export function itemFullyRefunded(receipt: Receipt, itemId: string) {
  const refunded = (receipt.refundItems ?? [])
    .filter((refund) => refund.item_id === itemId)
    .reduce((sum, refund) => sum + BigInt(refund.amount_minor_units), ZERO);
  const line = receipt.items.find((item) => item.id === itemId);
  return refunded >= BigInt(line?.line_total_minor_units ?? "0");
}
export function getDeviceId() {
  let id = localStorage.getItem("nomos-sync-device-id");
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem("nomos-sync-device-id", id);
  }
  return id;
}
export function errorOf(cause: unknown) {
  return cause instanceof Error
    ? cause.message
    : cause && typeof cause === "object" && "message" in cause && typeof cause.message === "string"
      ? cause.message
      : "No se pudo completar la operación.";
}
export type UnverifiedCorrectionField = {
  key: string;
  label: string;
  type: "text" | "number" | "select";
  options?: Array<{ value: string; label: string }>;
};
export const unverifiedCorrectionFields: Record<string, UnverifiedCorrectionField[]> = {
  account: [
    { key: "name", label: "Nombre de cuenta", type: "text" },
    {
      key: "serviceMode",
      label: "Tipo de atención",
      type: "select",
      options: [
        { value: "counter", label: "Mostrador" },
        { value: "takeout", label: "Para llevar" },
      ],
    },
  ],
  item: [
    { key: "quantity", label: "Cantidad", type: "number" },
    { key: "amount", label: "Importe en unidades menores", type: "number" },
    {
      key: "delivered",
      label: "Entregado",
      type: "select",
      options: [
        { value: "true", label: "Sí" },
        { value: "false", label: "No" },
      ],
    },
  ],
  payment: [{ key: "received", label: "Efectivo recibido en unidades menores", type: "number" }],
  cancel: [{ key: "reason", label: "Motivo de cancelación", type: "text" }],
  refund: [
    { key: "quantity", label: "Cantidad devuelta", type: "number" },
    { key: "reason", label: "Motivo del reembolso", type: "text" },
  ],
  correction: [
    { key: "received", label: "Efectivo recibido corregido en unidades menores", type: "number" },
    { key: "reason", label: "Motivo de corrección", type: "text" },
  ],
  cancel_item: [{ key: "reason", label: "Motivo de cancelación", type: "text" }],
  cash_movement: [
    {
      key: "direction",
      label: "Dirección",
      type: "select",
      options: [
        { value: "in", label: "Entrada" },
        { value: "out", label: "Salida" },
      ],
    },
    { key: "amount", label: "Importe en unidades menores", type: "number" },
    { key: "reason", label: "Concepto", type: "text" },
  ],
};
export const unverifiedFieldLabels: Record<string, string> = {
  localAccountId: "Cuenta local",
  serverAccountId: "Cuenta en servidor",
  linkedFrom: "Cuenta vinculada",
  productId: "Producto",
  localItemId: "Producto local",
  serverItemId: "Producto en servidor",
  paymentId: "Cobro",
  registerId: "Caja",
  quantity: "Cantidad",
  amount: "Importe en unidades menores",
  received: "Efectivo recibido en unidades menores",
  reason: "Motivo",
  name: "Nombre de cuenta",
  serviceMode: "Tipo de atención",
  delivered: "Entregado",
  direction: "Dirección",
};

export function minorUnitsInput(value: bigint, scale: number, decimal: string) {
  const digits = value.toString().padStart(scale + 1, "0");
  return scale ? `${digits.slice(0, -scale)}${decimal}${digits.slice(-scale)}` : digits;
}

export function cachedReceiptKey(snapshot: SalesSnapshot, id: string) {
  return Object.entries(snapshot.receipts ?? {}).find(
    ([key, candidate]) =>
      key === id || candidate.account.id === id || snapshot.accountIds?.[key] === id,
  )?.[0];
}

/** The business being sold for, plus the feedback and actions every section shares. */
export type SalesContext = {
  business: Business;
  isOnline: boolean;
  decimalSeparator: string;
  working: boolean;
  can: (permission: Permission) => boolean;
  /** Saves an operation here; it is sent behind. Null while nobody may operate. */
  record: <Type extends keyof Operations>(
    type: Type,
    data: Operations[Type],
  ) => Promise<string | null>;
  perform: (task: () => Promise<unknown>) => Promise<void>;
  fail: (message: string) => void;
  confirm: (message: string) => void;
  requirePedidosEnabled: () => boolean;
};

/** Review queues and histories shown under "Por revisar". */
export type ReviewQueues = {
  unverifiedReviews: UnverifiedOperationReview[];
  unverifiedReviewHistory: UnverifiedOperationHistory[];
  timeReviews: TimeReview[];
  timeReviewHistory: TimeReviewHistory[];
  pendingCashReviews: PendingCashReview[];
  cashReviewHistory: CashReviewHistory[];
  refundReviews: RefundReview[];
  refundReviewHistory: RefundReviewHistory[];
};

export function summarizeCash(summary: CashSummary, pendingCount = 0) {
  const opening = BigInt(summary.register.opening_amount_minor_units);
  const expected = BigInt(summary.expected_amount_minor_units);
  let movedIn = ZERO;
  let movedOut = ZERO;
  for (const movement of summary.movements) {
    const amount = BigInt(movement.amount_minor_units);
    if (movement.direction === "in") movedIn += amount;
    else movedOut += amount;
  }
  const expenses = BigInt(summary.expenses_minor_units ?? 0);
  const netSales = expected - opening - movedIn + movedOut + expenses;
  const hasLost = summary.participants.some((participant) => participant.status === "lost");
  const unfinished = summary.participants.some(
    (participant) => participant.status !== "lost" && !participant.finished_at,
  );
  const partial =
    pendingCount > 0 || unfinished || summary.time_review_pending || summary.refund_review_pending;
  return {
    opening,
    expected,
    movedIn,
    movedOut,
    expenses,
    netSales,
    hasLost,
    unfinished,
    partial,
  };
}
