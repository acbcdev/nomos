import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { TableKind } from "./business-types";
import { addArea, editTable, tableAt, tableKinds } from "./floor-model";
import { TableKindGlyph } from "./table-kind-glyph";
import type { FloorEditor } from "./use-floor-editor";

/** What can be done with the selection, plus undo and new areas. */
export function FloorToolbar({ editor }: { editor: FloorEditor }) {
  const { floor, canEdit, table, area, trim, setTrim, setError, change, canUndo, undo } = editor;
  const { createTable } = editor;
  return (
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
                <TableKindGlyph kind={kind} />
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
          disabled={!canUndo || !canEdit}
          onClick={undo}
        >
          Deshacer
        </Button>
        <NewArea editor={editor} />
      </div>
    </div>
  );
}

function NewArea({ editor }: { editor: FloorEditor }) {
  const { floor, canEdit, change, select } = editor;
  const [name, setName] = useState<string | null>(null);

  function submit(event: FormEvent) {
    event.preventDefault();
    const next = addArea(floor, name ?? "");
    if (change(next) && typeof next !== "string") {
      select({ area: next.areas.at(-1)!.name });
      setName(null);
    }
  }

  if (name === null)
    return (
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={!canEdit}
        onClick={() => setName("")}
      >
        + Área
      </Button>
    );
  return (
    <form className="flex items-center gap-1.5" onSubmit={submit}>
      <Input
        aria-label="Nombre del área nueva"
        placeholder="Nombre del área"
        className="w-40"
        maxLength={80}
        autoFocus
        value={name}
        onChange={(event) => setName(event.target.value)}
        onBlur={() => !name.trim() && setName(null)}
      />
      <Button type="submit" size="sm" variant="outline">
        Crear
      </Button>
    </form>
  );
}
