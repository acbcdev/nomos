import type { FloorArea, FloorCell } from "./business-types";
import {
  FLOOR_COLS,
  FLOOR_ROWS,
  ownerOf,
  paint,
  placeTable,
  rectCells,
  sameCell,
  tableAt,
  tableKinds,
} from "./floor-model";
import { TableKindGlyph } from "./table-kind-glyph";
import { useFloorDrag } from "./use-floor-drag";
import type { FloorEditor } from "./use-floor-editor";

const span = (values: number[]) => Math.max(...values) - Math.min(...values) + 1;
const columnsOf = (area: FloorArea) => span(area.cells.map((cell) => cell.col));
const rowsOf = (area: FloorArea) => span(area.cells.map((cell) => cell.row));
const firstCell = (area: FloorArea) =>
  [...area.cells].sort((a, b) => a.row - b.row || a.col - b.col)[0];

/** The plan: one button per cell, to tap or drag. */
export function FloorGrid({ editor }: { editor: FloorEditor }) {
  const { floor, canEdit, table, area, shaping, trim, select, change, createTable } = editor;
  const { dragging, press, preview, isTap } = useFloorDrag(editor);

  function tapCell(cell: FloorCell, shift: boolean) {
    if (!isTap()) return;
    const owner = ownerOf(floor.areas, cell);
    if (!owner) {
      if (shaping && !trim) change(paint(floor, shaping, [cell], "add"));
    } else if (table) {
      change(placeTable(floor, table, cell));
    } else if (owner.name !== shaping) {
      select({ area: owner.name });
    } else if (trim || shift) {
      change(paint(floor, shaping, [cell], "remove"));
    } else {
      createTable(cell);
    }
  }

  // The grid is as big as what it holds, with spare tracks to grow into while something is selected.
  const cells = floor.areas.flatMap((item) => item.cells);
  const usedCols = Math.max(1, ...cells.map((cell) => cell.col));
  const usedRows = Math.max(1, ...cells.map((cell) => cell.row));
  const spare = (size: number) => (dragging ? size : area ? 1 : 0);
  const cols = Math.min(FLOOR_COLS, usedCols + spare(Math.max(1, ...floor.areas.map(columnsOf))));
  const rows = Math.min(FLOOR_ROWS, usedRows + spare(Math.max(1, ...floor.areas.map(rowsOf))));

  return (
    <div className="overflow-x-auto rounded-lg border border-border bg-card p-3">
      {floor.areas.length === 0 ? (
        <p className="py-6 text-center text-[0.875rem] text-muted-foreground">
          El plano está vacío. Crea un área para empezar.
        </p>
      ) : (
        <div
          role="group"
          aria-label="Plano"
          className="grid w-max min-w-full select-none"
          style={{ gridTemplateColumns: `repeat(${cols}, minmax(5.75rem, 1fr))` }}
        >
          {rectCells({ col: 1, row: 1 }, { col: cols, row: rows }).map((cell) => {
            const owner = ownerOf(floor.areas, cell);
            const occupant = tableAt(floor.tables, cell);
            const active = Boolean(owner && owner.name === area?.name);
            const edge = (col: number, row: number) =>
              owner && ownerOf(floor.areas, { col, row })?.name !== owner.name;
            const corner = owner && sameCell(cell, firstCell(owner));
            return (
              <div
                key={`${cell.col}-${cell.row}`}
                data-col={cell.col}
                data-row={cell.row}
                className={[
                  "relative flex min-h-22 flex-col items-center justify-center p-1",
                  owner ? (active ? "bg-primary/35" : "bg-primary/12") : "",
                  active && trim ? "border-warn!" : "",
                  owner ? "border-(--accent-ink)/45" : "",
                  edge(cell.col, cell.row - 1) ? "border-t" : "",
                  edge(cell.col + 1, cell.row) ? "border-r" : "",
                  edge(cell.col, cell.row + 1) ? "border-b" : "",
                  edge(cell.col - 1, cell.row) ? "border-l" : "",
                  preview.some((item) => sameCell(item, cell))
                    ? "outline-2 -outline-offset-4 outline-dashed outline-(--accent-ink)"
                    : "",
                ].join(" ")}
              >
                {corner && (
                  <button
                    type="button"
                    className="absolute top-1 left-1.5 z-10 max-w-full truncate text-xs font-semibold text-muted-foreground"
                    onPointerDown={(event) => {
                      if (!canEdit) return;
                      select({ area: owner.name });
                      press(event, cell, owner.name);
                    }}
                    onClick={() => isTap() && select({ area: owner.name })}
                  >
                    {owner.name}
                  </button>
                )}
                {occupant ? (
                  <button
                    type="button"
                    aria-label={`${occupant.name}, ${tableKinds[occupant.kind].label}`}
                    aria-pressed={table?.id === occupant.id}
                    className={`mt-3 grid w-full touch-none justify-items-center gap-0.5 rounded-lg py-1 text-center hover:bg-foreground/5 aria-pressed:bg-primary/60 ${table && table.id !== occupant.id ? "opacity-40" : ""}`}
                    onPointerDown={(event) => press(event, cell)}
                    onClick={() =>
                      isTap() && select(table?.id === occupant.id ? null : { table: occupant.id })
                    }
                  >
                    <TableKindGlyph kind={occupant.kind} />
                    <span className="max-w-full truncate font-serif text-[0.875rem]">
                      {occupant.name}
                    </span>
                  </button>
                ) : owner || (shaping && !trim) ? (
                  <button
                    type="button"
                    aria-label={
                      owner
                        ? `Casilla ${cell.col}-${cell.row} de ${owner.name}`
                        : `Casilla libre ${cell.col}-${cell.row}`
                    }
                    disabled={!canEdit}
                    className={`grid size-full place-items-center rounded-lg text-faint hover:bg-foreground/5 ${active ? "touch-none" : ""} ${owner ? "" : "border border-dashed border-border"}`}
                    onPointerDown={(event) => press(event, cell)}
                    onClick={(event) => tapCell(cell, event.shiftKey)}
                  >
                    {active && trim ? "−" : "+"}
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
