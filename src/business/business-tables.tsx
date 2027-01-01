import { Button } from "@/components/ui/button";
import { cellOf } from "./floor-model";
import { FloorGrid } from "./floor-grid";
import { FloorSelectionBar } from "./floor-selection-bar";
import { FloorToolbar } from "./floor-toolbar";
import { Section } from "./page";
import { count } from "./plural";
import { useFloorEditor, type FloorEditorInput } from "./use-floor-editor";

export function BusinessTables(input: FloorEditorInput) {
  const editor = useFloorEditor(input);
  const { floor, table, select } = editor;
  const unplaced = floor.tables.filter((item) => !cellOf(item));

  return (
    <Section
      id="business-tables"
      title="Mesas y plano"
      count={count(floor.tables.length, "mesa")}
      className="mt-10"
    >
      <FloorToolbar editor={editor} />
      <FloorGrid editor={editor} />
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

      <FloorSelectionBar editor={editor} isOnline={input.isOnline} />
    </Section>
  );
}
