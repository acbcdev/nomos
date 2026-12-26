// What Configuración › Mesas would produce: areas named by the business, each table with a type.
// Inicio only reads this; creating and arranging tables lives elsewhere.
export type Kind = "redonda" | "cuadrada" | "rectangular" | "rectangular4" | "sofa" | "alta";
export const kinds: Record<Kind, { label: string; seats: number }> = {
  redonda: { label: "Redonda", seats: 2 },
  cuadrada: { label: "Cuadrada", seats: 4 },
  rectangular: { label: "Rectangular", seats: 6 },
  rectangular4: { label: "Rectangular pequeña", seats: 4 },
  sofa: { label: "Sofá", seats: 4 },
  alta: { label: "Alta", seats: 2 },
};

// col/row: cell in its area grid, set when arranging tables in Configuración. Cells never overlap.
export type Table = { name: string; kind: Kind; area: string; col: number; row: number };
const t = (n: number, kind: Kind, area: string, col: number, row: number): Table => ({
  name: `Mesa ${String(n).padStart(2, "0")}`,
  kind,
  area,
  col,
  row,
});

export const tables: Table[] = [
  t(1, "redonda", "Salón", 1, 1),
  t(2, "redonda", "Salón", 2, 1),
  t(3, "cuadrada", "Salón", 3, 1),
  t(4, "cuadrada", "Salón", 3, 2),
  t(5, "sofa", "Salón", 4, 1),
  t(6, "rectangular", "Salón", 1, 2),
  t(11, "rectangular4", "Salón", 2, 2),
  t(7, "cuadrada", "Terraza", 1, 1),
  t(8, "redonda", "Terraza", 2, 1),
  t(9, "alta", "Terraza", 1, 2),
  t(10, "alta", "Terraza", 2, 2),
];
export const areas = [...new Set(tables.map(({ area }) => area))];
export const grid = (area: string) => {
  const list = tables.filter((t) => t.area === area);
  return { cols: Math.max(...list.map((t) => t.col)), rows: Math.max(...list.map((t) => t.row)) };
};
