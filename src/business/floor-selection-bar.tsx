import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cellOf, editTable, removeArea, renameArea, tableKinds } from "./floor-model";
import { count } from "./plural";
import type { FloorEditor } from "./use-floor-editor";

/** Name, details and removal of the selection, with a hint of what to do next. */
export function FloorSelectionBar({
  editor,
  isOnline,
}: {
  editor: FloorEditor;
  isOnline: boolean;
}) {
  const { floor, canEdit, table, area, trim, error, select, change } = editor;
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
  );
}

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
