import { useEffect, useRef, useState } from "react";
import { kinds, type Kind } from "../inicio/seating";
import { flowOf, loadFlow, saveFlow } from "../mesas/flows";

// Demo state for the Configuración sections other than Equipo. Fields and values mirror production
// (BusinessSettings.tsx, business-types.ts); what production does not have yet is marked.
export type Biz = {
  name: string;
  currency: string;
  locale: string;
  timeZone: string;
  dayStart: string;
  modules: Record<"pedidos" | "mesas" | "inventario" | "gastos" | "notas", boolean>;
  offlineMargin: number;
  offlineLimit: number;
  cashEntry: "exact" | "received";
  counterTiming: "before_service" | "after_service";
  takeoutTiming: "before_service" | "after_service";
  refund: "disabled" | "total_only" | "total_and_items";
  counterTracking: boolean;
  takeoutTracking: boolean;
  // NOT in production yet (UI-REDESIGN.md «Cambios de dominio que exige el medio de pago»):
  methods: Record<"nequi" | "bre-b" | "tarjeta", { on: boolean; ref: string }>;
};
export const bizSeed: Biz = {
  name: "Café Laurel",
  currency: "COP",
  locale: "es-CO",
  timeZone: "America/Bogota",
  dayStart: "04:00",
  modules: {
    pedidos: true,
    mesas: true,
    inventario: true,
    gastos: true,
    notas: true,
  },
  offlineMargin: 12,
  offlineLimit: 48,
  cashEntry: "received",
  counterTiming: "before_service",
  takeoutTiming: "before_service",
  refund: "total_only",
  counterTracking: true,
  takeoutTracking: true,
  methods: {
    nequi: { on: true, ref: "300 123 4567" },
    "bre-b": { on: true, ref: "@cafelaurel" },
    tarjeta: { on: false, ref: "" },
  },
};

export function useBiz(online: boolean) {
  const [saved, setSaved] = useState<Biz>(() => {
    const flow = loadFlow();
    return { ...bizSeed, counterTiming: flow.timing, counterTracking: flow.tracking };
  });
  const [draft, setDraft] = useState(saved);
  const [notice, setNotice] = useState("");
  const dirty = JSON.stringify(saved) !== JSON.stringify(draft);
  return {
    draft,
    dirty,
    notice,
    set: (patch: Partial<Biz>) => setDraft((d) => ({ ...d, ...patch })),
    // Mesas needs Pedidos: turning Pedidos off turns Mesas off with it.
    setModule(id: keyof Biz["modules"], on: boolean) {
      setDraft((d) => ({
        ...d,
        modules: {
          ...d.modules,
          [id]: on,
          ...(id === "pedidos" && !on ? { mesas: false } : {}),
        },
      }));
    },
    discard: () => setDraft(saved),
    save() {
      if (!online) return setNotice("Guardar necesita conexión.");
      setSaved(draft);
      const flow = flowOf({ timing: draft.counterTiming, tracking: draft.counterTracking });
      if (flow) saveFlow(flow);
      setNotice("Cambios guardados.");
    },
    clear: () => setNotice(""),
  };
}
export type BizState = ReturnType<typeof useBiz>;

export type Product = {
  id: string;
  name: string;
  price: number;
  mode: "quantity" | "amount";
  active: boolean;
};
const prod = (
  id: string,
  name: string,
  price: number,
  mode: Product["mode"] = "quantity",
  active = true,
): Product => ({
  id,
  name,
  price,
  mode,
  active,
});
export function useCatalog(online: boolean) {
  const [list, setList] = useState<Product[]>([
    prod("1", "Capuchino", 9500),
    prod("2", "Latte", 10500),
    prod("3", "Cold brew", 11000),
    prod("4", "Tostada de aguacate", 14750),
    prod("5", "Pandebono", 3500),
    prod("6", "Torta de zanahoria", 8500),
    prod("7", "Varios (por importe)", 0, "amount"),
    prod("8", "Chocolate caliente", 9000, "quantity", false),
  ]);
  const [notice, setNotice] = useState("");
  return {
    list,
    notice,
    clear: () => setNotice(""),
    // returns the error to show, or null when saved. id null = new.
    save(id: string | null, p: Omit<Product, "id">): string | null {
      if (!online) return "Guardar necesita conexión.";
      const name = p.name.trim();
      if (!name) return "Escribe un nombre.";
      if (list.some((x) => x.id !== id && x.name.toLowerCase() === name.toLowerCase()))
        return "Ya existe un producto con ese nombre.";
      if (p.mode === "quantity" && p.price <= 0) return "El precio debe ser mayor que cero.";
      const next = { ...p, name };
      setList((l) =>
        id
          ? l.map((x) => (x.id === id ? { ...next, id } : x))
          : [...l, { ...next, id: `n${l.length + 1}-${Date.now()}` }],
      );
      setNotice(id ? "Producto guardado." : "Producto creado.");
      return null;
    },
  };
}
export type CatalogState = ReturnType<typeof useCatalog>;

// Mesas: the floor is a grid of cells (FLOOR_COLS wide, rows as needed). An area is any set of cells (a rectangle,
// an L, ...); a table sits in one cell and belongs to the area that owns that cell.
export const FLOOR_COLS = 12; // the floor scrolls sideways past what the dialog shows (FLOOR_FIT columns)
export const FLOOR_FIT = 6;
export const FLOOR_MAX_ROWS = 10;
export type Pos = { x: number; y: number };
export type Table = Pos & { name: string; kind: Kind };
export type Area = { id: string; name: string; cells: Pos[] };
const rect = (x0: number, y0: number, x1: number, y1: number): Pos[] =>
  Array.from({ length: (x1 - x0 + 1) * (y1 - y0 + 1) }, (_, i) => ({
    x: x0 + (i % (x1 - x0 + 1)),
    y: y0 + Math.floor(i / (x1 - x0 + 1)),
  }));
const table = (n: number, kind: Kind, x: number, y: number): Table => ({
  name: `Mesa ${String(n).padStart(2, "0")}`,
  kind,
  x,
  y,
});
const same = (a: Pos, b: Pos) => a.x === b.x && a.y === b.y;

function fitsShift(areas: Area[], areaId: string, dx: number, dy: number) {
  const a = areas.find((x) => x.id === areaId);
  return (
    !!a &&
    a.cells.every((c) => {
      const m = { x: c.x + dx, y: c.y + dy };
      return (
        m.x >= 1 &&
        m.x <= FLOOR_COLS &&
        m.y >= 1 &&
        m.y <= FLOOR_MAX_ROWS &&
        !areas.some((o) => o.id !== areaId && o.cells.some((q) => same(q, m)))
      );
    })
  );
}

// Keep the plan anchored at (1,1): moving or trimming areas away from the top/left never leaves empty margin, so the
// floor stays as small as what it holds. ponytail: only grows right/down; growing left/up would need negative space.
function anchor<S extends { areas: Area[]; tables: Table[] }>(s: S): S {
  const cells = s.areas.flatMap((a) => a.cells);
  if (!cells.length) return s;
  const dx = 1 - Math.min(...cells.map((c) => c.x));
  const dy = 1 - Math.min(...cells.map((c) => c.y));
  if (!dx && !dy) return s;
  const m = <P extends Pos>(p: P): P => ({ ...p, x: p.x + dx, y: p.y + dy });
  return {
    ...s,
    areas: s.areas.map((a) => ({ ...a, cells: a.cells.map(m) })),
    tables: s.tables.map(m),
  };
}

export function useSalonConfig(online: boolean) {
  const [state, setState] = useState<{ areas: Area[]; tables: Table[] }>({
    areas: [
      { id: "salon", name: "Salón", cells: rect(1, 1, 4, 2) },
      { id: "terraza", name: "Terraza", cells: rect(5, 1, 6, 2) },
    ],
    tables: [
      table(1, "redonda", 1, 1),
      table(2, "redonda", 2, 1),
      table(3, "cuadrada", 3, 1),
      table(4, "cuadrada", 3, 2),
      table(5, "sofa", 4, 1),
      table(6, "rectangular", 1, 2),
      table(11, "rectangular4", 2, 2),
      table(7, "cuadrada", 5, 1),
      table(8, "redonda", 6, 1),
      table(9, "alta", 5, 2),
      table(10, "alta", 6, 2),
    ],
  });
  // Handlers run from pointer listeners made on an older render, so read and write through a ref.
  const ref = useRef(state);
  useEffect(() => {
    ref.current = state;
  }, [state]);
  // Undo: one snapshot per action.
  const past = useRef<(typeof state)[]>([]);
  const [depth, setDepth] = useState(0);
  const push = () => {
    past.current = [...past.current.slice(-29), ref.current];
    setDepth(past.current.length);
  };
  const commit = (raw: typeof state) => {
    const next = anchor(raw);
    push();
    ref.current = next;
    setState(next);
  };
  const [notice, setNotice] = useState("");
  const guard = () => {
    if (!online) setNotice("Cambiar el plano necesita conexión.");
    return online;
  };
  const owner = (x: number, y: number) =>
    ref.current.areas.find((a) => a.cells.some((c) => c.x === x && c.y === y));
  const tableAt = (x: number, y: number) => ref.current.tables.find((t) => t.x === x && t.y === y);
  const all = state.tables.map((t) => t.name);
  return {
    areas: state.areas,
    tables: state.tables,
    canUndo: depth > 0,
    undo() {
      const prev = past.current.pop();
      if (!prev) return;
      ref.current = prev;
      setState(prev);
      setDepth(past.current.length);
    },
    notice,
    online,
    clear: () => setNotice(""),
    // for render and for handlers made on the same render (the ref-based `owner` above is for stale listeners)
    owner: (x: number, y: number) =>
      state.areas.find((a) => a.cells.some((c) => c.x === x && c.y === y)),
    nextName() {
      let n = all.length + 1;
      while (all.includes(`Mesa ${String(n).padStart(2, "0")}`)) n++;
      return `Mesa ${String(n).padStart(2, "0")}`;
    },
    addTable(x: number, y: number, name: string) {
      if (!guard() || !owner(x, y) || tableAt(x, y)) return;
      commit({
        ...ref.current,
        tables: [...ref.current.tables, { name, kind: "cuadrada", x, y }],
      });
    },
    // returns an error for the form, or null
    editTable(current: string, next: { name: string; kind: Kind }): string | null {
      if (!guard()) return "Cambiar el plano necesita conexión.";
      const name = next.name.trim();
      if (!name) return "Escribe un nombre.";
      if (name !== current && all.includes(name)) return "Ya hay una mesa con ese nombre.";
      commit({
        ...ref.current,
        tables: ref.current.tables.map((t) =>
          t.name === current ? { ...t, name, kind: next.kind } : t,
        ),
      });
      return null;
    },
    removeTable(name: string) {
      if (!guard()) return;
      commit({
        ...ref.current,
        tables: ref.current.tables.filter((t) => t.name !== name),
      });
      setNotice(`${name} quitada del plano. Su historial se conserva.`);
    },
    // Move a table to an empty cell of any area.
    moveTable(name: string, x: number, y: number) {
      if (!guard() || !owner(x, y) || tableAt(x, y)) return;
      commit({
        ...ref.current,
        tables: ref.current.tables.map((t) => (t.name === name ? { ...t, x, y } : t)),
      });
    },
    // Give cells to the area (only free ones) or take them away (only its own, without a table).
    // An area left without cells disappears.
    paint(areaId: string, cells: Pos[], mode: "add" | "remove") {
      if (!guard()) return;
      const { areas, tables } = ref.current;
      const ok = (c: Pos) => c.x >= 1 && c.x <= FLOOR_COLS && c.y >= 1 && c.y <= FLOOR_MAX_ROWS;
      const next = areas
        .map((a) => {
          if (a.id !== areaId) return a;
          if (mode === "add") {
            const add = cells.filter(
              (c) => ok(c) && !owner(c.x, c.y) && !a.cells.some((x) => same(x, c)),
            );
            return { ...a, cells: [...a.cells, ...add] };
          }
          return {
            ...a,
            cells: a.cells.filter(
              (c) => !cells.some((x) => same(x, c)) || tables.some((t) => same(t, c)),
            ),
          };
        })
        .filter((a) => a.cells.length > 0);
      commit({ ...ref.current, areas: next });
    },
    // Would the whole area fit after moving by (dx, dy)? Inside the floor, not on another area.
    canShift: (areaId: string, dx: number, dy: number) => fitsShift(state.areas, areaId, dx, dy),
    // Move a whole area (its cells and the tables on them). False when it does not fit.
    shiftArea(areaId: string, dx: number, dy: number): boolean {
      if (!guard()) return false;
      const { areas, tables } = ref.current;
      const a = areas.find((x) => x.id === areaId);
      if (!a || !fitsShift(areas, areaId, dx, dy)) return false;
      const moved = a.cells.map((c) => ({ x: c.x + dx, y: c.y + dy }));
      commit({
        areas: areas.map((x) => (x.id === areaId ? { ...x, cells: moved } : x)),
        tables: tables.map((t) =>
          a.cells.some((c) => same(c, t)) ? { ...t, x: t.x + dx, y: t.y + dy } : t,
        ),
      });
      return true;
    },
    rename(areaId: string, name: string) {
      if (!guard()) return;
      commit({
        ...ref.current,
        areas: ref.current.areas.map((a) => (a.id === areaId ? { ...a, name } : a)),
      });
    },
    // New area: one cell at the first free spot; shape it afterwards. Returns an error or the new id.
    addArea(name: string): { error?: string; id?: string } {
      const n = name.trim();
      if (!guard()) return { error: "Cambiar el plano necesita conexión." };
      if (!n) return { error: "Escribe un nombre." };
      if (ref.current.areas.some((a) => a.name.toLowerCase() === n.toLowerCase()))
        return { error: "Ya existe esa área." };
      const id = `a${ref.current.areas.length + 1}-${Date.now()}`;
      for (let y = 1; y <= FLOOR_MAX_ROWS; y++)
        for (let x = 1; x <= FLOOR_COLS; x++)
          if (!owner(x, y)) {
            commit({
              ...ref.current,
              areas: [...ref.current.areas, { id, name: n, cells: [{ x, y }] }],
            });
            return { id };
          }
      return { error: "No hay espacio en el plano." };
    },
    // Delete the area with its tables (undo brings them back).
    removeArea(areaId: string) {
      if (!guard()) return;
      const { areas, tables } = ref.current;
      const a = areas.find((x) => x.id === areaId);
      if (!a) return;
      const gone = tables.filter((t) => a.cells.some((c) => same(c, t)));
      commit({
        areas: areas.filter((x) => x.id !== areaId),
        tables: tables.filter((t) => !gone.includes(t)),
      });
      setNotice(
        `${a.name} eliminada${gone.length ? ` con ${gone.length} mesas` : ""}. Su historial se conserva.`,
      );
    },
  };
}
export type SalonConfig = ReturnType<typeof useSalonConfig>;
export { kinds };
