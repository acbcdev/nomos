import { State } from "@/business/page";
import type { FloorArea } from "@/business/business-types";
import type { SaleTable } from "./storage";
import { tableAttention, tableTones, type TableView } from "./table-views";

type Kind = NonNullable<SaleTable["kind"]>;
type Box = [x: number, y: number, width: number, height: number, radius: number];
/** Center of a seat and whether it sits sideways. Half of it tucks under the top. */
type Seat = [x: number, y: number, turn?: number];

// viewBox is 64x48, centered on (32, 24).
const tops: Record<Kind, Box> = {
  redonda: [19, 11, 26, 26, 13],
  cuadrada: [20, 12, 24, 24, 6],
  rectangular: [13, 13, 38, 22, 6],
  rectangular4: [16, 13, 32, 22, 6],
  sofa: [19, 17, 26, 14, 5],
  alta: [22, 14, 20, 20, 10],
};
const seats: Record<Kind, Seat[]> = {
  redonda: [
    [32, 7],
    [32, 41, 180],
  ],
  cuadrada: [
    [32, 7.5],
    [32, 40.5, 180],
    [15.5, 24, 270],
    [48.5, 24, 90],
  ],
  rectangular: [
    [23, 8],
    [41, 8],
    [23, 40, 180],
    [41, 40, 180],
    [8, 24, 270],
    [56, 24, 90],
  ],
  rectangular4: [
    [24.5, 8],
    [39.5, 8],
    [24.5, 40, 180],
    [39.5, 40, 180],
  ],
  sofa: [
    [32, 9],
    [32, 39, 180],
  ],
  alta: [
    [16, 24, 270],
    [48, 24, 90],
  ],
};

const seatPaint =
  "fill-[color-mix(in_oklab,var(--foreground)_14%,var(--card))] transition-[fill,opacity] group-data-[state=occupied]:fill-[color-mix(in_oklab,var(--c)_25%,var(--card))] group-hover:fill-(--c) group-hover:opacity-20 group-aria-pressed:fill-(--c)! group-aria-pressed:opacity-30!";
const topPaint =
  "fill-[color-mix(in_oklab,var(--foreground)_24%,var(--card))] stroke-[color-mix(in_oklab,var(--foreground)_13%,var(--card))] [stroke-width:1.5] transition-colors group-data-[state=occupied]:fill-[color-mix(in_oklab,var(--c)_48%,var(--card))] group-data-[state=occupied]:stroke-[color-mix(in_oklab,var(--c)_27%,var(--card))] group-aria-pressed:fill-(--c)! group-aria-pressed:stroke-(--c)!";

function Glyph({ kind }: { kind: Kind }) {
  const [x, y, width, height, radius] = tops[kind];
  const wide = kind === "sofa";
  return (
    <svg viewBox="0 0 64 48" aria-hidden="true" className="block w-[min(5.5rem,100%)]">
      {seats[kind].map(([cx, cy, turn = 0]) => (
        <rect
          key={`${cx}-${cy}`}
          transform={`translate(${cx} ${cy}) rotate(${turn})`}
          x={wide ? -15 : -6.5}
          y={wide ? 0 : -2}
          width={wide ? 30 : 13}
          height={13}
          rx={6.5}
          className={seatPaint}
        />
      ))}
      <rect x={x} y={y} width={width} height={height} rx={radius} className={topPaint} />
    </svg>
  );
}

const tile =
  "group grid w-full max-w-32 justify-items-center gap-1 rounded-2xl px-1 py-2 text-center transition-[opacity,background-color] duration-200 [--c:var(--foreground)] hover:bg-foreground/5 aria-pressed:bg-foreground/5 data-[tone=info]:[--c:var(--info)] data-[tone=ok]:[--c:var(--ok)] data-[tone=warn]:[--c:var(--warn)]";

type Props = {
  tables: TableView[];
  /** Saved area shapes; cells are positions on the whole floor. */
  shapes?: FloorArea[];
  selectedId: string;
  onSelect: (id: string) => void;
};

/** Every table where the business placed it; tables without a cell flow after the areas. */
export function SalesFloor({ tables, shapes = [], selectedId, onSelect }: Props) {
  const areas = new Map<string, TableView[]>();
  for (const table of tables) {
    const area = table.area ?? "";
    areas.set(area, [...(areas.get(area) ?? []), table]);
  }
  const named = areas.size > 1 || !areas.has("");
  return (
    <div
      role="group"
      aria-label="Mesas del salón"
      className="flex flex-wrap items-stretch gap-px overflow-hidden rounded-lg border border-border bg-border [&:has([aria-pressed=true])_button:not([aria-pressed=true])]:opacity-35"
    >
      {[...areas]
        .sort(([a], [b]) => Number(!a) - Number(!b))
        .map(([area, list]) => {
          // Each area is drawn from the corner of its shape; empty cells inside it stay empty.
          const corner = shapes.find((shape) => shape.name === area)?.cells ?? [];
          const left = corner.length ? Math.min(...corner.map((cell) => cell.col)) : 1;
          const top = corner.length ? Math.min(...corner.map((cell) => cell.row)) : 1;
          const cols = area ? Math.max(...list.map((table) => table.grid_col ?? 1)) - left + 1 : 0;
          return (
            <section
              key={area}
              aria-label={area || "Sin ubicar"}
              className="min-w-0 overflow-x-auto bg-[color-mix(in_oklab,var(--seed)_8%,var(--card))] px-2 py-3"
              style={{ flex: `${cols || 2} 1 ${cols ? cols * 6 : 14}rem` }}
            >
              {named && (
                <p className="mb-2 px-1 text-xs font-semibold text-muted-foreground">
                  {area || "Sin ubicar"}
                </p>
              )}
              <ul
                className="grid justify-items-center gap-x-1 gap-y-3"
                style={{
                  gridTemplateColumns: cols
                    ? `repeat(${cols}, minmax(5.75rem, 1fr))`
                    : "repeat(auto-fill, minmax(6.5rem, 1fr))",
                }}
              >
                {list.map((table) => (
                  <li
                    key={table.id}
                    className="grid w-full justify-items-center"
                    style={
                      area
                        ? {
                            gridColumn: table.grid_col! - left + 1,
                            gridRow: table.grid_row! - top + 1,
                          }
                        : undefined
                    }
                  >
                    <Tile table={table} selected={table.id === selectedId} onSelect={onSelect} />
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
    </div>
  );
}

function Tile({
  table,
  selected,
  onSelect,
}: {
  table: TableView;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const { label } = tableAttention[table.attention];
  const free = table.status !== "occupied";
  return (
    <button
      type="button"
      className={tile}
      data-state={free ? "free" : "occupied"}
      data-tone={tableTones[table.attention]}
      aria-pressed={selected}
      aria-label={`${table.name}, ${label.toLocaleLowerCase("es")}, ${table.accounts.length} ${table.accounts.length === 1 ? "cuenta" : "cuentas"}`}
      title={table.name}
      onClick={() => onSelect(table.id)}
    >
      <span className="relative grid w-full place-items-center">
        <Glyph kind={table.kind ?? "cuadrada"} />
        <b className="absolute font-serif text-base font-normal text-foreground group-aria-pressed:text-background">
          {table.name.match(/\S+$/)?.[0].slice(0, 4)}
        </b>
      </span>
      {free ? (
        <small className="text-xs text-faint">{label}</small>
      ) : (
        <State tone={tableTones[table.attention]} className="whitespace-nowrap">
          {label}
        </State>
      )}
    </button>
  );
}

/** On narrow screens the floor scrolls away, so tables can also be switched next to the panel. */
export function TablePicker({
  tables,
  selectedId,
  onSelect,
}: {
  tables: TableView[];
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  return (
    <ul
      aria-label="Cambiar de mesa"
      className="sticky top-[var(--frame-bar,4.25rem)] z-2 grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-1 border-b border-border bg-background py-2 min-[900px]:hidden"
    >
      {tables
        .toSorted((a, b) => a.name.localeCompare(b.name, "es", { numeric: true }))
        .map((table) => (
          <li key={table.id}>
            <button
              type="button"
              className="min-h-11 w-full rounded-lg bg-[color-mix(in_oklab,var(--foreground)_8%,transparent)] font-serif tabular-nums [--c:var(--foreground)] data-[state=occupied]:bg-[color-mix(in_oklab,var(--c)_25%,var(--card))] data-[tone=info]:[--c:var(--info)] data-[tone=ok]:[--c:var(--ok)] data-[tone=warn]:[--c:var(--warn)] aria-pressed:bg-(--c)! aria-pressed:text-background"
              data-state={table.status === "occupied" ? "occupied" : "free"}
              data-tone={tableTones[table.attention]}
              aria-pressed={table.id === selectedId}
              aria-label={`Cambiar a ${table.name}, ${tableAttention[table.attention].label.toLocaleLowerCase("es")}`}
              onClick={() => onSelect(table.id)}
            >
              {table.name.match(/\S+$/)?.[0].slice(0, 4)}
            </button>
          </li>
        ))}
    </ul>
  );
}
