import { useEffect, useState } from "react";
import { applyNow } from "@/sync/outbox";
import type { ReadClient } from "@/sync/read-business";
import type { BusinessTable, Feedback, FloorArea, FloorCell } from "./business-types";
import { anchor, nextTableName, placeTable, readFloor, type Floor } from "./floor-model";

type Selection = { table: string } | { area: string } | null;

export type FloorEditorInput = {
  client: ReadClient;
  businessId: string;
  tables: BusinessTable[];
  areas: FloorArea[];
  isOnline: boolean;
  feedback: Feedback;
  onTablesChange: (next: BusinessTable[]) => void;
  onAreasChange: (next: FloorArea[]) => void;
};

/** The floor being edited: what is selected, how it is saved and how to undo it. */
export function useFloorEditor({
  client,
  businessId,
  tables,
  areas,
  isOnline,
  feedback,
  onTablesChange,
  onAreasChange,
}: FloorEditorInput) {
  const [selection, setSelection] = useState<Selection>(null);
  const [trim, setTrim] = useState(false);
  const [past, setPast] = useState<Floor[]>([]);
  const [pending, setPending] = useState<Floor | null>(null);
  const [error, setError] = useState("");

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

  return {
    floor,
    canEdit,
    /** The selected table, and the selected area or the one holding that table. */
    table,
    area,
    /** Name of the area being shaped, when no table is selected. */
    shaping,
    trim,
    setTrim,
    error,
    setError,
    select,
    change,
    canUndo: past.length > 0,
    undo,
    createTable,
  };
}

export type FloorEditor = ReturnType<typeof useFloorEditor>;
