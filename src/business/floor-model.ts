import type { BusinessTable, FloorArea, FloorCell, TableKind } from "./business-types";

// The floor is one grid shared by every area: an area is any set of cells, a table takes one of them.
// Every operation returns a new floor, or why it cannot be done.

export const FLOOR_COLS = 12;
export const FLOOR_ROWS = 10;

export type Floor = { areas: FloorArea[]; tables: BusinessTable[] };

export const tableKinds: Record<TableKind, { label: string; seats: number }> = {
  redonda: { label: "Redonda", seats: 2 },
  cuadrada: { label: "Cuadrada", seats: 4 },
  rectangular: { label: "Rectangular", seats: 6 },
  rectangular4: { label: "Rectangular pequeña", seats: 4 },
  sofa: { label: "Sofá", seats: 4 },
  alta: { label: "Alta", seats: 2 },
};

export const sameCell = (a: FloorCell, b: FloorCell) => a.col === b.col && a.row === b.row;
export const cellOf = (table: BusinessTable): FloorCell | null =>
  table.area && table.grid_col && table.grid_row
    ? { col: table.grid_col, row: table.grid_row }
    : null;
export const ownerOf = (areas: FloorArea[], cell: FloorCell) =>
  areas.find((area) => area.cells.some((owned) => sameCell(owned, cell)));
export const tableAt = (tables: BusinessTable[], cell: FloorCell) =>
  tables.find((table) => table.grid_col === cell.col && table.grid_row === cell.row);

const inside = ({ col, row }: FloorCell) =>
  col >= 1 && col <= FLOOR_COLS && row >= 1 && row <= FLOOR_ROWS;

export function rectCells(a: FloorCell, b: FloorCell) {
  const cells: FloorCell[] = [];
  for (let row = Math.min(a.row, b.row); row <= Math.max(a.row, b.row); row++)
    for (let col = Math.min(a.col, b.col); col <= Math.max(a.col, b.col); col++)
      cells.push({ col, row });
  return cells;
}

const unplaced = (table: BusinessTable): BusinessTable => ({
  ...table,
  area: null,
  grid_col: null,
  grid_row: null,
});
const shifted = (table: BusinessTable, cols: number, rows: number): BusinessTable => ({
  ...table,
  grid_col: table.grid_col! + cols,
  grid_row: table.grid_row! + rows,
});
const move = (cell: FloorCell, cols: number, rows: number) => ({
  col: cell.col + cols,
  row: cell.row + rows,
});

/** First offset where a block of that size covers only free cells. */
function freeSpot(areas: FloorArea[], width: number, height: number) {
  for (let row = 1; row + height - 1 <= FLOOR_ROWS; row++)
    for (let col = 1; col + width - 1 <= FLOOR_COLS; col++) {
      const block = rectCells({ col, row }, { col: col + width - 1, row: row + height - 1 });
      if (block.every((cell) => !ownerOf(areas, cell))) return { col, row, block };
    }
  return null;
}

/** The saved areas plus, for tables arranged before areas had a shape, a rectangle per area beside them. */
export function readFloor(tables: BusinessTable[], saved: FloorArea[]): Floor {
  const areas = [...saved];
  const legacy = new Map<string, BusinessTable[]>();
  for (const table of tables)
    if (cellOf(table) && !saved.some((area) => area.name === table.area))
      legacy.set(table.area!, [...(legacy.get(table.area!) ?? []), table]);

  const moved = new Map<string, BusinessTable>();
  for (const [name, list] of legacy) {
    const cols = list.map((table) => table.grid_col!);
    const rows = list.map((table) => table.grid_row!);
    const left = Math.min(...cols);
    const top = Math.min(...rows);
    const spot = freeSpot(areas, Math.max(...cols) - left + 1, Math.max(...rows) - top + 1);
    if (!spot) continue;
    areas.push({ name, cells: spot.block });
    for (const table of list) moved.set(table.id, shifted(table, spot.col - left, spot.row - top));
  }
  return {
    areas,
    tables: tables.map((original) => {
      const table = moved.get(original.id) ?? original;
      const cell = cellOf(table);
      return cell && ownerOf(areas, cell)?.name === table.area ? table : unplaced(table);
    }),
  };
}

/** Keeps the plan starting at the top left corner. */
export function anchor(floor: Floor): Floor {
  const cells = floor.areas.flatMap((area) => area.cells);
  if (!cells.length) return floor;
  const cols = 1 - Math.min(...cells.map((cell) => cell.col));
  const rows = 1 - Math.min(...cells.map((cell) => cell.row));
  if (!cols && !rows) return floor;
  return {
    areas: floor.areas.map((area) => ({
      ...area,
      cells: area.cells.map((cell) => move(cell, cols, rows)),
    })),
    tables: floor.tables.map((table) => (cellOf(table) ? shifted(table, cols, rows) : table)),
  };
}

/** Adds free cells to the area, or releases its empty ones. An area without cells disappears. */
export function paint(floor: Floor, name: string, cells: FloorCell[], mode: "add" | "remove") {
  const areas = floor.areas
    .map((area) => {
      if (area.name !== name) return area;
      if (mode === "add") {
        const added = cells.filter((cell) => inside(cell) && !ownerOf(floor.areas, cell));
        return { ...area, cells: [...area.cells, ...added] };
      }
      const kept = area.cells.filter(
        (owned) => !cells.some((cell) => sameCell(cell, owned)) || tableAt(floor.tables, owned),
      );
      return { ...area, cells: kept };
    })
    .filter((area) => area.cells.length > 0);
  return { ...floor, areas };
}

/** Moves an area with the tables on it, or null when it does not fit there. */
export function shiftArea(floor: Floor, name: string, cols: number, rows: number): Floor | null {
  const area = floor.areas.find((item) => item.name === name);
  if (!area) return null;
  const cells = area.cells.map((cell) => move(cell, cols, rows));
  const fits = cells.every(
    (cell) => inside(cell) && (ownerOf(floor.areas, cell)?.name ?? name) === name,
  );
  if (!fits) return null;
  return {
    areas: floor.areas.map((item) => (item === area ? { ...area, cells } : item)),
    tables: floor.tables.map((table) => (table.area === name ? shifted(table, cols, rows) : table)),
  };
}

const taken = (names: string[], name: string) =>
  names.some((other) => other.toLowerCase() === name.toLowerCase());

export function addArea(floor: Floor, rawName: string): Floor | string {
  const name = rawName.trim();
  if (!name) return "Escribe un nombre.";
  if (
    taken(
      floor.areas.map((area) => area.name),
      name,
    )
  )
    return "Ya existe esa área.";
  const spot = freeSpot(floor.areas, 1, 1);
  if (!spot) return "No hay espacio en el plano.";
  return { ...floor, areas: [...floor.areas, { name, cells: spot.block }] };
}

export function renameArea(floor: Floor, from: string, rawName: string): Floor | string {
  const name = rawName.trim();
  if (!name) return "Escribe un nombre.";
  const others = floor.areas.map((area) => area.name).filter((other) => other !== from);
  if (taken(others, name)) return "Ya existe esa área.";
  return {
    areas: floor.areas.map((area) => (area.name === from ? { ...area, name } : area)),
    tables: floor.tables.map((table) => (table.area === from ? { ...table, area: name } : table)),
  };
}

export function removeArea(floor: Floor, name: string): Floor {
  return {
    areas: floor.areas.filter((area) => area.name !== name),
    tables: floor.tables.filter((table) => table.area !== name),
  };
}

export function nextTableName(tables: BusinessTable[]) {
  const names = tables.map((table) => table.name);
  const label = (n: number) => `Mesa ${String(n).padStart(2, "0")}`;
  let n = names.length + 1;
  while (names.includes(label(n))) n++;
  return label(n);
}

/** Puts a table on an empty cell of any area. */
export function placeTable(floor: Floor, table: BusinessTable, cell: FloorCell): Floor | null {
  const area = ownerOf(floor.areas, cell);
  if (!area || tableAt(floor.tables, cell)) return null;
  const placed = { ...table, area: area.name, grid_col: cell.col, grid_row: cell.row };
  const exists = floor.tables.some((item) => item.id === table.id);
  return {
    ...floor,
    tables: exists
      ? floor.tables.map((item) => (item.id === table.id ? placed : item))
      : [...floor.tables, placed],
  };
}

export function editTable(
  floor: Floor,
  id: string,
  change: { name?: string; kind?: TableKind },
): Floor | string {
  const name = change.name?.trim();
  if (name === "") return "Escribe un nombre.";
  const others = floor.tables.filter((table) => table.id !== id).map((table) => table.name);
  if (name && taken(others, name)) return "Ya hay una mesa con ese nombre.";
  return {
    ...floor,
    tables: floor.tables.map((table) =>
      table.id === id ? { ...table, ...change, name: name ?? table.name } : table,
    ),
  };
}
