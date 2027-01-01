export type CashEntryMode = "exact" | "received";
export type PaymentTiming = "before_service" | "after_service";
export type RefundMode = "disabled" | "total_only" | "total_and_items";
export type FloorCell = { col: number; row: number };
export type FloorArea = { name: string; cells: FloorCell[] };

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
/** Shared busy flag and result messages for every section of the screen. */
export type Feedback = {
  working: boolean;
  perform: (task: () => Promise<void>) => Promise<void>;
  fail: (message: string) => void;
  confirm: (message: string) => void;
};
