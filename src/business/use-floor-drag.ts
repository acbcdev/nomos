import { useRef, useState, type PointerEvent } from "react";
import type { FloorCell } from "./business-types";
import {
  ownerOf,
  paint,
  placeTable,
  rectCells,
  sameCell,
  shiftArea,
  tableAt,
  type Floor,
} from "./floor-model";
import type { FloorEditor } from "./use-floor-editor";

/** `handle` is the area grabbed by its name, which moves whole whatever sits on that cell. */
type Drag = { from: FloorCell; to: FloorCell; shift: boolean; handle?: string };

/** Dragging on the plan: moves tables and areas, or paints cells of the area being shaped. */
export function useFloorDrag({ floor, canEdit, trim, shaping, change, select }: FloorEditor) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragged = useRef(false);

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

  return {
    dragging: drag !== null,
    press,
    preview: previewCells(),
    /** False for the click that ends a drag. */
    isTap: () => !dragged.current,
  };
}
