import { useEffect, useRef, useState, type FormEvent, type PointerEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Section } from "./page";
import {
  addArea,
  anchor,
  cellOf,
  editTable,
  FLOOR_COLS,
  FLOOR_ROWS,
  nextTableName,
  ownerOf,
  paint,
  placeTable,
  readFloor,
  rectCells,
  removeArea,
  renameArea,
  sameCell,
  shiftArea,
  tableAt,
  tableKinds,
  type Floor,
} from "./floor-model";
import type { ReadClient } from "@/sync/read-business";
import { applyNow } from "@/sync/outbox";
import type { BusinessTable, Feedback, FloorArea, FloorCell, TableKind } from "./business-types";

type Selection = { table: string } | { area: string } | null;
/** `handle` is the area grabbed by its name, which moves whole whatever sits on that cell. */
type Drag = { from: FloorCell; to: FloorCell; shift: boolean; handle?: string };

const count = (n: number, word: string) => `${n} ${n === 1 ? word : `${word}s`}`;
const span = (values: number[]) => Math.max(...values) - Math.min(...values) + 1;
const columnsOf = (area: FloorArea) => span(area.cells.map((cell) => cell.col));
const rowsOf = (area: FloorArea) => span(area.cells.map((cell) => cell.row));

export function BusinessTables({
  client,
  businessId,
  tables,
  areas,
  isOnline,
  feedback,
  onTablesChange,
  onAreasChange,
}: {
  client: ReadClient;
  businessId: string;
  tables: BusinessTable[];
  areas: FloorArea[];
  isOnline: boolean;
  feedback: Feedback;
  onTablesChange: (next: BusinessTable[]) => void;
  onAreasChange: (next: FloorArea[]) => void;
}) {
  const [selection, setSelection] = useState<Selection>(null);
  const [trim, setTrim] = useState(false);
  const [past, setPast] = useState<Floor[]>([]);
  const [pending, setPending] = useState<Floor | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [newArea, setNewArea] = useState<string | null>(null);
  const [error, setError] = useState("");
  const dragged = useRef(false);

  const floor = pending ?? readFloor(tables, areas);
  const canEdit = isOnline && !feedback.working && !pending;
  const table =
    selection && "table" in selection
      ? floor.tables.find((item) => item.id === selection.table)
      : undefined;
  const areaName = selection && "area" in selection ? selection.area : table?.area;
  const area = floor.areas.find((item) => item.name === areaName);
  const shaping = !table && area ? area.name : null;

  function select(next: Selection) {
    setError("");
    if (!next || !("area" in next) || next.area !== shaping) setTrim(false);
    setSelection(next);
  }

  // V and X switch between moving and trimming the selected area.
  useEffect(() => {
    if (!shaping) return;
    const onKey = (event: KeyboardEvent) => {
      const typing = (event.target as HTMLElement).matches("input, textarea, select");
      if (typing || event.metaKey || event.ctrlKey) return;
      if (event.key.toLowerCase() === "v") setTrim(false);
      if (event.key.toLowerCase() === "x") setTrim(true);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [shaping]);

  /** Saves the whole floor. Undoing is saving an earlier one. */
  async function save(next: Floor, previous: Floor) {
    let saved = false;
    setPending(next);
    await feedback.perform(async () => {
      feedback.fail("");
      const failure = await applyNow(client, businessId, "floor.save", {
        areas: next.areas,
        tables: next.tables.map(({ id, name, kind, area, grid_col, grid_row }) => ({
          id,
          name,
          shape: kind,
          // A table off the plan has no cell; the server keeps these columns empty.
          area: area as string,
          col: grid_col as number,
          row: grid_row as number,
        })),
        removed: previous.tables
          .filter((old) => !next.tables.some((item) => item.id === old.id))
          .map((old) => old.id),
      });
      if (failure) {
        feedback.fail(failure);
        return;
      }
      saved = true;
      onAreasChange(next.areas);
      onTablesChange(next.tables);
      feedback.confirm("Plano actualizado.");
    });
    setPending(null);
    return saved;
  }

  /** Applies a change of the floor, or shows why it cannot be done. */
  function change(next: Floor | string | null) {
    if (!next || !canEdit) return false;
    if (typeof next === "string") {
      setError(next);
      return false;
    }
    setError("");
    const previous = floor;
    void save(anchor(next), previous).then((saved) => {
      if (saved) setPast((stack) => [...stack.slice(-29), previous]);
    });
    return true;
  }

  function undo() {
    const previous = past.at(-1);
    if (!previous || !canEdit) return;
    select(null);
    void save(previous, floor).then((saved) => {
      if (saved) setPast((stack) => stack.slice(0, -1));
    });
  }

  function createTable(cell: FloorCell) {
    const created: BusinessTable = {
      id: crypto.randomUUID(),
      name: nextTableName(floor.tables),
      status: "available",
      kind: "cuadrada",
      area: null,
      grid_col: null,
      grid_row: null,
    };
    if (change(placeTable(floor, created, cell))) select({ table: created.id });
  }

  function tapCell(cell: FloorCell, shift: boolean) {
    if (dragged.current) return;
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

  // What a drag does depends on where it starts: a table moves to a cell, an area moves whole, and
  // on the selected area (trimming) or on free cells (widening) it paints a rectangle.
  const draggedTable = ({ from, handle }: Drag) =>
    handle ? undefined : tableAt(floor.tables, from);
  function carriedArea(gesture: Drag) {
    if (gesture.handle) return floor.areas.find((item) => item.name === gesture.handle);
    const owner = ownerOf(floor.areas, gesture.from);
    const trimmed = (trim || gesture.shift) && owner?.name === shaping;
    return draggedTable(gesture) || trimmed ? undefined : owner;
  }

  function dragResult(gesture: Drag): Floor | null {
    const { from, to } = gesture;
    const moving = draggedTable(gesture);
    if (moving) return placeTable(floor, moving, to);
    const whole = carriedArea(gesture);
    if (whole) return shiftArea(floor, whole.name, to.col - from.col, to.row - from.row);
    const owner = ownerOf(floor.areas, from);
    if (owner) return paint(floor, owner.name, rectCells(from, to), "remove");
    return shaping && !trim ? paint(floor, shaping, rectCells(from, to), "add") : null;
  }

  function press(event: PointerEvent, from: FloorCell, handle?: string) {
    if (!canEdit || event.button > 0) return;
    const start: Drag = { from, to: from, shift: event.shiftKey, handle };
    let current = start;
    const move = (moved: globalThis.PointerEvent) => {
      const target = document
        .elementFromPoint?.(moved.clientX, moved.clientY)
        ?.closest<HTMLElement>("[data-col]");
      if (!target) return;
      const to = { col: Number(target.dataset.col), row: Number(target.dataset.row) };
      if (sameCell(to, current.to)) return;
      current = { ...start, to };
      dragged.current = true;
      setDrag(current);
    };
    const end = (ended: globalThis.PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      setDrag(null);
      // The click that follows a drag on the same button must not count as a tap.
      setTimeout(() => (dragged.current = false));
      if (ended.type !== "pointerup" || sameCell(current.to, from)) return;
      const moving = draggedTable(current);
      const grabbed = handle ?? ownerOf(floor.areas, from)?.name;
      if (change(dragResult(current))) {
        if (moving) select({ table: moving.id });
        else if (grabbed) select({ area: grabbed });
      }
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  }

  // Cells highlighted while dragging: where the thing would land, or the rectangle being painted.
  function previewCells(): FloorCell[] {
    if (!drag) return [];
    if (draggedTable(drag)) return [drag.to];
    const whole = carriedArea(drag);
    if (whole)
      return whole.cells.map((cell) => ({
        col: cell.col + drag.to.col - drag.from.col,
        row: cell.row + drag.to.row - drag.from.row,
      }));
    return rectCells(drag.from, drag.to);
  }
  const preview = previewCells();

  // The grid is as big as what it holds, with spare tracks to grow into while something is selected.
  const cells = floor.areas.flatMap((item) => item.cells);
  const usedCols = Math.max(1, ...cells.map((cell) => cell.col));
  const usedRows = Math.max(1, ...cells.map((cell) => cell.row));
  const spare = (size: number) => (drag ? size : area ? 1 : 0);
  const cols = Math.min(FLOOR_COLS, usedCols + spare(Math.max(1, ...floor.areas.map(columnsOf))));
  const rows = Math.min(FLOOR_ROWS, usedRows + spare(Math.max(1, ...floor.areas.map(rowsOf))));
  const unplaced = floor.tables.filter((item) => !cellOf(item));

  function submitArea(event: FormEvent) {
    event.preventDefault();
    const next = addArea(floor, newArea ?? "");
    if (change(next) && typeof next !== "string") {
      select({ area: next.areas.at(-1)!.name });
      setNewArea(null);
    }
  }

  const hint = !isOnline
    ? "Sin conexión: puedes ver el plano; cambiarlo necesita conexión."
    : table
      ? cellOf(table)
        ? `${tableKinds[table.kind].label}. Arrástrala o toca una casilla vacía para moverla.`
        : "Toca una casilla de un área para colocarla."
      : area
        ? trim
          ? "Toca o arrastra sobre sus casillas vacías para soltarlas."
          : "Arrástrala para moverla. Toca una casilla libre para ampliarla."
        : "Toca un área para darle forma o moverla. Arrastra una mesa para cambiarla de casilla.";

  return (
    <Section
      id="business-tables"
      title="Mesas y plano"
      count={count(floor.tables.length, "mesa")}
      className="mt-10"
    >
      <div className="mb-2 flex min-h-11 flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {table ? (
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Tipo de mesa">
              {(Object.keys(tableKinds) as TableKind[]).map((kind) => (
                <Button
                  key={kind}
                  type="button"
                  size="icon"
                  variant={kind === table.kind ? "default" : "outline"}
                  role="radio"
                  aria-checked={kind === table.kind}
                  aria-label={`${tableKinds[kind].label}, ${tableKinds[kind].seats} sillas`}
                  title={`${tableKinds[kind].label} · ${tableKinds[kind].seats} sillas`}
                  disabled={!canEdit}
                  onClick={() => change(editTable(floor, table.id, { kind }))}
                >
                  <KindGlyph kind={kind} />
                </Button>
              ))}
            </div>
          ) : area ? (
            <>
              <div className="flex gap-1" role="radiogroup" aria-label="Al tocar el área">
                {(
                  [
                    [false, "Mover", "V"],
                    [true, "Recortar", "X"],
                  ] as const
                ).map(([value, label, key]) => (
                  <Button
                    key={label}
                    type="button"
                    size="sm"
                    variant={trim === value ? "default" : "outline"}
                    role="radio"
                    aria-checked={trim === value}
                    aria-keyshortcuts={key}
                    title={`${label} (${key})`}
                    disabled={!canEdit}
                    onClick={() => setTrim(value)}
                  >
                    {label}
                  </Button>
                ))}
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!canEdit}
                onClick={() => {
                  const empty = area.cells.find((cell) => !tableAt(floor.tables, cell));
                  if (empty) createTable(empty);
                  else setError("Amplía el área para agregar otra mesa.");
                }}
              >
                + Mesa
              </Button>
            </>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!past.length || !canEdit}
            onClick={undo}
          >
            Deshacer
          </Button>
          {newArea === null ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!canEdit}
              onClick={() => setNewArea("")}
            >
              + Área
            </Button>
          ) : (
            <form className="flex items-center gap-1.5" onSubmit={submitArea}>
              <Input
                aria-label="Nombre del área nueva"
                placeholder="Nombre del área"
                className="w-40"
                maxLength={80}
                autoFocus
                value={newArea}
                onChange={(event) => setNewArea(event.target.value)}
                onBlur={() => !newArea.trim() && setNewArea(null)}
              />
              <Button type="submit" size="sm" variant="outline">
                Crear
              </Button>
            </form>
          )}
        </div>
      </div>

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
                      onClick={() => !dragged.current && select({ area: owner.name })}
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
                        !dragged.current &&
                        select(table?.id === occupant.id ? null : { table: occupant.id })
                      }
                    >
                      <KindGlyph kind={occupant.kind} />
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

      {unplaced.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="text-[0.8125rem] text-muted-foreground">Sin ubicar</span>
          {unplaced.map((item) => (
            <Button
              key={item.id}
              type="button"
              size="sm"
              variant={table?.id === item.id ? "default" : "outline"}
              aria-pressed={table?.id === item.id}
              onClick={() => select(table?.id === item.id ? null : { table: item.id })}
            >
              {item.name}
            </Button>
          ))}
        </div>
      )}

      <div className="sticky bottom-0 mt-3 grid min-h-20 items-center gap-3 border-t border-border bg-background py-3 sm:grid-cols-[minmax(0,12rem)_1fr_auto]">
        <div className="min-w-0">
          {table ? (
            <NameInput
              key={`table-${table.id}`}
              label="Nombre de la mesa"
              name={table.name}
              disabled={!canEdit}
              onRename={(name) => change(editTable(floor, table.id, { name }))}
            />
          ) : area ? (
            <NameInput
              key={`area-${area.name}`}
              label="Nombre del área"
              name={area.name}
              disabled={!canEdit}
              onRename={(name) => {
                if (change(renameArea(floor, area.name, name))) select({ area: name.trim() });
              }}
            />
          ) : (
            <b className="font-serif text-[1.125rem] font-normal">Plano</b>
          )}
          <p className="text-xs text-muted-foreground">
            {table
              ? `${table.area ?? "Sin ubicar"} · ${tableKinds[table.kind].seats} sillas`
              : area
                ? `${count(area.cells.length, "casilla")} · ${count(floor.tables.filter((item) => item.area === area.name).length, "mesa")}`
                : `${count(floor.areas.length, "área")} · ${count(floor.tables.length, "mesa")}`}
          </p>
        </div>
        <p
          role={error ? "alert" : undefined}
          className={`text-[0.8125rem] ${error || !isOnline ? "text-warn" : "text-muted-foreground"}`}
        >
          {error || hint}
        </p>
        {(table || area) && (
          <div className="flex items-center justify-end gap-3">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-warn"
              disabled={!canEdit}
              onClick={() => {
                const next = table
                  ? { ...floor, tables: floor.tables.filter((item) => item.id !== table.id) }
                  : removeArea(floor, area!.name);
                if (change(next)) select(null);
              }}
            >
              {table ? "Quitar mesa" : "Eliminar área"}
            </Button>
            <Button type="button" size="sm" onClick={() => select(null)}>
              Listo
            </Button>
          </div>
        )}
      </div>
    </Section>
  );
}

const firstCell = (area: FloorArea) =>
  [...area.cells].sort((a, b) => a.row - b.row || a.col - b.col)[0];

/** Title of the selection, renamed in place. */
function NameInput({
  label,
  name,
  disabled,
  onRename,
}: {
  label: string;
  name: string;
  disabled: boolean;
  onRename: (name: string) => void;
}) {
  const [draft, setDraft] = useState(name);
  const commit = () => draft !== name && onRename(draft);
  return (
    <Input
      aria-label={label}
      className="font-serif text-[1.125rem]"
      maxLength={80}
      disabled={disabled}
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => event.key === "Enter" && commit()}
    />
  );
}

/** Top view of each table type. */
function KindGlyph({ kind }: { kind: TableKind }) {
  const wide = kind === "rectangular" || kind === "sofa";
  return (
    <svg
      viewBox="0 0 32 24"
      aria-hidden="true"
      className="h-6 w-8 fill-none stroke-current [stroke-width:1.5]"
    >
      {kind === "redonda" || kind === "alta" ? (
        <circle cx="16" cy="12" r={kind === "alta" ? 5 : 8} />
      ) : (
        <rect
          x={wide ? 4 : kind === "rectangular4" ? 7 : 9}
          y={kind === "cuadrada" ? 5 : 7}
          width={wide ? 24 : kind === "rectangular4" ? 18 : 14}
          height={kind === "cuadrada" ? 14 : 10}
          rx="2"
        />
      )}
      {kind === "sofa" && <path d="M4 3h24" />}
    </svg>
  );
}
