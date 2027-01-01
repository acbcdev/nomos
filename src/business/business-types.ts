import type { createBackendClient } from "@/backend/client";

export const permissions = [
  ["business.configure", "Configurar negocio"],
  ["team.manage", "Gestionar equipo"],
  ["catalog.manage", "Gestionar catálogo"],
  ["devices.authorize", "Autorizar o renovar celulares"],
  ["devices.revoke", "Revocar o declarar celulares perdidos"],
  ["operations.review", "Revisar operaciones"],
  ["cash.open", "Abrir y preparar caja"],
  ["cash.collect", "Cobrar en efectivo"],
  ["orders.write", "Operar Pedidos"],
  ["tables.write", "Operar Mesas"],
  ["scheduled_orders.write", "Operar Encargos"],
  ["inventory.write", "Operar Inventario"],
  ["inventory.adjust", "Registrar mermas y devoluciones físicas"],
  ["expenses.write", "Operar Gastos"],
  ["notes.write", "Operar Notas"],
  ["costs.read", "Consultar costos"],
] as const;
export type Permission = (typeof permissions)[number][0];
export type CashEntryMode = "exact" | "received";
export type PaymentTiming = "before_service" | "after_service";
export type RefundMode = "disabled" | "total_only" | "total_and_items";
export type FloorCell = { col: number; row: number };
export type FloorArea = { name: string; cells: FloorCell[] };

export type Business = {
  /** Shape of each area on the floor plan. */
  floor_areas?: FloorArea[];
  id: string;
  name: string;
  accent: string;
  currency: string;
  locale: string;
  time_zone: string;
  operational_day_start: string;
  enabled_modules: string[];
  first_amount_at: string | null;
  offline_margin_hours: number;
  offline_hard_limit_hours: number;
  cash_entry_mode: CashEntryMode;
  counter_payment_timing: PaymentTiming;
  takeout_payment_timing: PaymentTiming;
  refund_mode: RefundMode;
  counter_service_tracking: boolean;
  takeout_service_tracking: boolean;
};
export type Member = {
  name?: string | null;
  user_id: string;
  email: string | null;
  permissions: Partial<Record<Permission, boolean>>;
};
export type Product = {
  id: string;
  name: string;
  price_minor_units: number | string;
  sale_mode: string;
  active: boolean;
  category?: string | null;
};
export type TableKind = "redonda" | "cuadrada" | "rectangular" | "rectangular4" | "sofa" | "alta";
export type BusinessTable = {
  id: string;
  name: string;
  status: string;
  area: string | null;
  kind: TableKind;
  grid_col: number | null;
  grid_row: number | null;
};
export type DeviceSyncStatus = {
  device_id: string;
  name: string;
  synced_revision: number;
  required_revision: number;
};
export type BackendClient = ReturnType<typeof createBackendClient>;
/** Shared busy flag and result messages for every section of the screen. */
export type Feedback = {
  working: boolean;
  perform: (task: () => Promise<void>) => Promise<void>;
  fail: (message: string) => void;
  confirm: (message: string) => void;
};
