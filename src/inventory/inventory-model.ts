import type { ActionResult } from "@/sync/keep";
import { compatibleUnits, type InventoryUnit } from "./units";

export type InventoryItem = {
  id: string;
  name: string;
  kind: "ingredient" | "product";
  unit: InventoryUnit;
  /** What the movements add up to, this member's unsynced ones included. It may be negative. */
  quantity: number;
  productId: string | null;
  active: boolean;
  /** What a package held the last time it was bought, in the item's unit. */
  lastPackage: number | null;
};

export type InventoryMovement = {
  id: string;
  itemId: string;
  type: "purchase" | "entry" | "consumption" | "loss" | "return" | "count";
  /** Signed, in the item's unit. */
  quantity: number;
  cost: number | null;
  reason: string;
  expenseId: string | null;
  /** Empty when this member may not read when someone else recorded it. */
  recordedAt: string;
  pending: boolean;
};

/** A delivered product that may still come back to stock. */
export type Returnable = { id: string; productId: string; label: string; quantity: number };

export const movementNames: Record<InventoryMovement["type"], string> = {
  purchase: "Compra",
  entry: "Entrada",
  consumption: "Consumo por ventas",
  loss: "Merma",
  return: "Devolución física",
  count: "Conteo físico",
};

const unitNames: Record<InventoryUnit, string> = {
  mg: "mg",
  g: "g",
  kg: "kg",
  ml: "ml",
  l: "l",
  unit: "u",
};
export const unitName = (unit: InventoryUnit) => unitNames[unit];

export const formatQuantity = (quantity: number, unit: InventoryUnit, locale = "es-CO") =>
  `${new Intl.NumberFormat(locale, { maximumFractionDigits: 6 }).format(quantity)} ${unitName(unit)}`;

export const allUnits = Object.keys(unitNames) as InventoryUnit[];
export const unitsFor = (item: InventoryItem | undefined) =>
  item ? compatibleUnits(item.unit) : allUnits;

/** Runs an action showing its result; resolves to whether it was saved. */
export type Run = (task: () => Promise<ActionResult>) => Promise<boolean>;
