import { useState, type FormEvent } from "react";
import { Plus, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Section } from "./Page";
import type { BackendClient, BusinessTable, Feedback, TableKind } from "./business-types";

const MAX_COLS = 12;
const MAX_ROWS = 10;

const tableKinds: readonly { id: TableKind; label: string }[] = [
  { id: "redonda", label: "Redonda (2)" },
  { id: "cuadrada", label: "Cuadrada (4)" },
  { id: "rectangular4", label: "Rectangular (4)" },
  { id: "rectangular", label: "Rectangular (6)" },
  { id: "sofa", label: "Sofá (4)" },
  { id: "alta", label: "Alta (2)" },
];
const tableKindLabels = new Map<TableKind, string>(tableKinds.map(({ id, label }) => [id, label]));

type TableLayout = {
  kind: TableKind;
  area: string | null;
  col: number | null;
  row: number | null;
};

type LayoutSnapshot = {
  tableId: string;
  layout: TableLayout;
};

function areaList(tables: BusinessTable[], extraAreas: string[]) {
  const seen = new Set<string>();
  for (const table of tables) if (table.area) seen.add(table.area);
  for (const area of extraAreas) if (area.trim()) seen.add(area.trim());
  if (seen.size === 0) seen.add("Salón");
  return [...seen];
}

export function BusinessTables({
  client,
  businessId,
  tables,
  isOnline,
  feedback,
  onTablesChange,
}: {
  client: BackendClient;
  businessId: string;
  tables: BusinessTable[];
  isOnline: boolean;
  feedback: Feedback;
  onTablesChange: (next: BusinessTable[]) => void;
}) {
  const [extraAreas, setExtraAreas] = useState<string[]>([]);
  const areas = areaList(tables, extraAreas);
  const [selectedArea, setSelectedArea] = useState(areas[0]);
  const activeArea = areas.includes(selectedArea) ? selectedArea : areas[0];
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [newTableName, setNewTableName] = useState("");
  const [newAreaName, setNewAreaName] = useState("");
  const [undoStack, setUndoStack] = useState<LayoutSnapshot[]>([]);

  const selected = tables.find((table) => table.id === selectedId) ?? null;
  const areaTables = tables.filter(
    (table) => table.area === activeArea && table.grid_col !== null && table.grid_row !== null,
  );
  const unplacedTables = tables.filter(
    (table) => !table.area || table.grid_col === null || table.grid_row === null,
  );

  const maxCol = Math.max(2, ...areaTables.map((table) => table.grid_col ?? 1));
  const maxRow = Math.max(2, ...areaTables.map((table) => table.grid_row ?? 1));
  const cols = Math.min(MAX_COLS, maxCol + 1);
  const rows = Math.min(MAX_ROWS, maxRow + 1);

  async function saveLayout(table: BusinessTable, next: TableLayout, recordUndo = true) {
    if (!isOnline) {
      feedback.fail("Cambiar el plano necesita conexión.");
      return;
    }
    const previous: LayoutSnapshot = {
      tableId: table.id,
      layout: {
        kind: table.kind,
        area: table.area,
        col: table.grid_col,
        row: table.grid_row,
      },
    };
    await feedback.perform(async () => {
      feedback.fail("");
      const { data, error } = await client.rpc("set_business_table_layout", {
        p_business_id: businessId,
        p_table_id: table.id,
        p_kind: next.kind,
        p_area: next.area,
        p_col: next.col,
        p_row: next.row,
      });
      if (error) {
        feedback.fail(error.message);
        return;
      }
      const updated = data as BusinessTable;
      onTablesChange(tables.map((item) => (item.id === updated.id ? updated : item)));
      setUndoStack((stack) => (recordUndo ? [...stack, previous] : stack.slice(0, -1)));
      feedback.confirm(`Plano actualizado para ${updated.name}.`);
    });
  }

  async function handleCreateTable(event: FormEvent) {
    event.preventDefault();
    const trimmed = newTableName.trim();
    if (!trimmed || !isOnline) return;
    await feedback.perform(async () => {
      feedback.fail("");
      const { data, error } = await client.rpc("create_business_table", {
        p_business_id: businessId,
        p_name: trimmed,
      });
      if (error) {
        feedback.fail(error.message);
        return;
      }
      const created = data as BusinessTable;
      onTablesChange([...tables, created]);
      setSelectedId(created.id);
      setNewTableName("");
      feedback.confirm(`Mesa creada: ${created.name}.`);
    });
  }

  function handleAddArea(event: FormEvent) {
    event.preventDefault();
    const trimmed = newAreaName.trim();
    if (!trimmed) return;
    if (!areas.includes(trimmed)) setExtraAreas((current) => [...current, trimmed]);
    setSelectedArea(trimmed);
    setNewAreaName("");
  }

  async function handleUndo() {
    const last = undoStack[undoStack.length - 1];
    if (!last) return;
    const target = tables.find((table) => table.id === last.tableId);
    if (!target) return;
    await saveLayout(target, last.layout, false);
  }

  return (
    <Section
      id="business-tables"
      title="Mesas y plano"
      count={`${tables.length} ${tables.length === 1 ? "mesa" : "mesas"}`}
      action={
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={undoStack.length === 0 || !isOnline || feedback.working}
          onClick={() => void handleUndo()}
        >
          <Undo2 size={15} aria-hidden="true" />
          Deshacer
        </Button>
      }
      className="mt-10"
    >
      {!isOnline && (
        <p className="mb-4 rounded-lg border border-border bg-card px-4 py-3 text-[0.8125rem] text-warn">
          Cambiar el plano necesita conexión. Puedes consultar la distribución actual.
        </p>
      )}

      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div role="tablist" aria-label="Áreas del plano" className="flex flex-wrap gap-1.5">
          {areas.map((area) => (
            <button
              key={area}
              type="button"
              role="tab"
              aria-selected={area === activeArea}
              onClick={() => setSelectedArea(area)}
              className={`min-h-10 rounded-lg border px-3 text-[0.8125rem] font-medium transition-colors ${
                area === activeArea
                  ? "border-(--accent-ink) bg-primary/45 text-foreground"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              {area}
            </button>
          ))}
        </div>

        <form className="flex items-center gap-2" onSubmit={handleAddArea}>
          <Input
            aria-label="Nueva área"
            placeholder="Nueva área…"
            value={newAreaName}
            maxLength={80}
            onChange={(event) => setNewAreaName(event.target.value)}
            className="w-40"
          />
          <Button type="submit" variant="outline" size="sm" disabled={!newAreaName.trim()}>
            <Plus size={15} aria-hidden="true" />
            Área
          </Button>
        </form>
      </div>

      <div className="overflow-x-auto rounded-lg border border-border bg-[color-mix(in_oklab,var(--seed)_8%,var(--card))] p-3">
        <div
          role="grid"
          aria-label={`Plano de ${activeArea}`}
          className="grid gap-2"
          style={{ gridTemplateColumns: `repeat(${cols}, minmax(5.5rem, 1fr))` }}
        >
          {Array.from({ length: rows * cols }, (_, index) => {
            const col = (index % cols) + 1;
            const row = Math.floor(index / cols) + 1;
            const occupant = areaTables.find(
              (table) => table.grid_col === col && table.grid_row === row,
            );
            if (occupant) {
              const isSelected = occupant.id === selected?.id;
              return (
                <button
                  key={`${col}-${row}`}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setSelectedId(isSelected ? null : occupant.id)}
                  className={`flex min-h-16 flex-col items-center justify-center rounded-xl border px-2 py-2 text-center transition-colors ${
                    isSelected
                      ? "border-(--accent-ink) bg-primary/55 text-foreground ring-1 ring-(--accent-ink)"
                      : "border-border bg-card text-foreground hover:bg-muted/60"
                  }`}
                >
                  <span className="font-serif text-[0.9375rem] leading-tight">{occupant.name}</span>
                  <span className="text-[0.75rem] text-muted-foreground">
                    {tableKindLabels.get(occupant.kind) ?? occupant.kind}
                  </span>
                </button>
              );
            }
            return (
              <button
                key={`${col}-${row}`}
                type="button"
                aria-label={`Colocar en columna ${col}, fila ${row}`}
                disabled={!selected || !isOnline || feedback.working}
                onClick={() => {
                  if (!selected) return;
                  void saveLayout(selected, {
                    kind: selected.kind,
                    area: activeArea,
                    col,
                    row,
                  });
                }}
                className="flex min-h-16 items-center justify-center rounded-xl border border-dashed border-border/80 text-xs text-muted-foreground transition-colors enabled:hover:border-(--accent-ink) enabled:hover:bg-primary/20 disabled:opacity-40"
              >
                {selected ? "+" : ""}
              </button>
            );
          })}
        </div>
      </div>

      {selected && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card p-4">
          <div className="grid gap-2">
            <p className="text-[0.875rem] font-semibold">
              {selected.name}{" "}
              <span className="font-normal text-muted-foreground">
                {selected.area
                  ? `· ${selected.area} (${selected.grid_col}, ${selected.grid_row})`
                  : "· Sin ubicar (toca una casilla del plano)"}
              </span>
            </p>
            <div role="group" aria-label="Tipo de mesa" className="flex flex-wrap gap-1.5">
              {tableKinds.map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={selected.kind === id}
                  disabled={!isOnline || feedback.working}
                  onClick={() =>
                    void saveLayout(selected, {
                      kind: id,
                      area: selected.area,
                      col: selected.grid_col,
                      row: selected.grid_row,
                    })
                  }
                  className={`min-h-9 rounded-lg border px-2.5 text-[0.75rem] font-medium transition-colors ${
                    selected.kind === id
                      ? "border-(--accent-ink) bg-primary/45 text-foreground"
                      : "border-border bg-background text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {selected.area && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!isOnline || feedback.working}
                onClick={() =>
                  void saveLayout(selected, {
                    kind: selected.kind,
                    area: null,
                    col: null,
                    row: null,
                  })
                }
              >
                Quitar del plano
              </Button>
            )}
            <Button type="button" size="sm" onClick={() => setSelectedId(null)}>
              Listo
            </Button>
          </div>
        </div>
      )}

      {unplacedTables.length > 0 && (
        <div className="mt-4">
          <p className="mb-2 text-[0.8125rem] font-medium text-muted-foreground">
            Sin ubicar (elige una mesa y toca una casilla)
          </p>
          <div className="flex flex-wrap gap-2">
            {unplacedTables.map((table) => {
              const isSelected = table.id === selected?.id;
              return (
                <button
                  key={table.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setSelectedId(isSelected ? null : table.id)}
                  className={`min-h-10 rounded-lg border px-3 text-[0.8125rem] font-medium transition-colors ${
                    isSelected
                      ? "border-(--accent-ink) bg-primary/45 text-foreground"
                      : "border-border bg-card text-foreground hover:bg-muted/50"
                  }`}
                >
                  {table.name}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <form
        className="mt-4 flex flex-wrap items-end gap-2"
        onSubmit={(e) => void handleCreateTable(e)}
      >
        <div className="grid gap-1">
          <label
            htmlFor="new-table-name"
            className="text-[0.8125rem] font-medium text-muted-foreground"
          >
            Nueva mesa
          </label>
          <Input
            id="new-table-name"
            placeholder="Ej. Mesa 5"
            value={newTableName}
            maxLength={80}
            disabled={!isOnline || feedback.working}
            onChange={(event) => setNewTableName(event.target.value)}
            className="w-52"
          />
        </div>
        <Button
          type="submit"
          variant="outline"
          disabled={!isOnline || feedback.working || !newTableName.trim()}
        >
          Agregar mesa
        </Button>
      </form>
    </Section>
  );
}
