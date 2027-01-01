import type { BackendClient } from "@/business/business-types";
import type { InventoryItemSnapshot } from "./storage";

export const units = ["mg", "g", "kg", "ml", "l", "unit"] as const;
export type Unit = (typeof units)[number];
export type InventoryItem = InventoryItemSnapshot;
export type Product = { id: string; name: string; sale_mode: "quantity" | "amount" };
export type Business = {
  id: string;
  name: string;
  enabled_modules: string[];
  accent?: string;
  currency?: string;
  locale?: string;
  time_zone?: string;
};
export type Presentation = {
  id: string;
  name: string;
  package_content: number;
  package_unit: Unit;
};
export type InventoryMovement = {
  operation_id: string;
  item_id: string;
  item_name: string;
  movement_kind: string;
  quantity_base: number | null;
  purchase_amount_minor_units: string | null;
  operational_day: string;
  created_at: string;
};
export type DeviceAllocation = {
  item_id: string;
  item_name: string;
  product_id: string | null;
  device_id: string;
  device_name: string;
  assigned_quantity: number;
  used_quantity: number;
  reserved_quantity: number;
  available_quantity: number;
};
export type InventoryRecipe = {
  id: string;
  version: number;
  name: string;
  yield_quantity: number | null;
  yield_unit: string | null;
  ingredients: unknown;
};
export type ProductRecipeLink = {
  product_id: string;
  recipe_id: string;
  recipe_name: string;
  recipe_version: number;
};
export type ExpenseOption = {
  operation_id: string;
  description: string;
  amount_minor_units: string;
};
export type ExpenseInventoryLink = {
  expense_operation_id: string;
  expense_description: string;
  amount_minor_units: string;
  inventory_operation_id: string;
  item_name: string;
  quantity_base: number | null;
  linked_at: string;
};
export type InventoryAdjustment = {
  operation_id: string;
  item_id: string;
  item_name: string;
  device_id: string;
  kind: string;
  quantity: number;
  reason: string;
  returned_item_id: string | null;
  created_at: string;
};
export type ReturnableItem = {
  item_id: string;
  item_name: string;
  product_id: string;
  delivered_quantity: number;
  returned_quantity: number;
};

export function errorText(error: unknown) {
  return error instanceof Error
    ? error.message
    : error && typeof error === "object" && "message" in error && typeof error.message === "string"
      ? error.message
      : "No se pudo completar la operación.";
}

/** Shared busy flag, connectivity and result messages for every Inventory section. */
export type Feedback = {
  working: boolean;
  online: boolean;
  perform: (task: () => Promise<void>, options?: { keepNotice?: boolean }) => Promise<void>;
  fail: (message: string) => void;
  confirm: (message: string) => void;
};

/** What every block of Administración needs, including how to reload after a write. */
export type AdministrationSection = {
  client: BackendClient;
  business: Business;
  feedback: Feedback;
  onSaved: () => Promise<void>;
};
