import { useState } from "react";

// Demo stock for Café Laurel. Mirrors production: "por reponer" means a confirmed balance of 0
// (there is no minimum field), entries work offline as pending drafts, adjustments need connection.
export type Unit = "l" | "kg" | "g" | "unit";
export type MoveKind = "Compra" | "Entrada manual" | "Merma" | "Sobrante" | "Devolución";
export type Move = {
  id: string;
  kind: MoveKind;
  qty: number; // signed, in the item's base unit
  who: string;
  at: string;
  amount?: number;
  reason?: string;
  pending?: boolean;
};
export type Item = {
  id: string;
  name: string;
  finished: boolean; // true = producto terminado
  unit: Unit;
  qty: number; // confirmed balance; pending entries never touch it
  moves: Move[];
};
export type Role = "all" | "write" | "read";
export const roles: readonly [Role, string][] = [
  ["all", "Operar y ajustar"],
  ["write", "Solo operar"],
  ["read", "Solo consulta"],
];
export type AdjustKind = "Merma" | "Sobrante" | "Devolución";
export const adjustKinds: readonly [AdjustKind, string][] = [
  ["Merma", "Merma"],
  ["Sobrante", "Sobrante físico contado"],
  ["Devolución", "Devolución física de producto terminado"],
];

const m = (
  id: string,
  kind: MoveKind,
  qty: number,
  at: string,
  extra: Partial<Move> = {},
): Move => ({ id, kind, qty, at, who: "Camila Gómez", ...extra });

const seed = (): Item[] => [
  {
    id: "leche",
    name: "Leche entera",
    finished: false,
    unit: "l",
    qty: 0,
    moves: [m("a1", "Merma", -2, "Ayer 17:40", { reason: "Se cortó en la nevera" })],
  },
  {
    id: "vasos",
    name: "Vasos de 12 oz",
    finished: false,
    unit: "unit",
    qty: 0,
    moves: [m("b1", "Compra", 100, "Lun 7", { amount: 38000 })],
  },
  { id: "canela", name: "Canela molida", finished: false, unit: "g", qty: 0, moves: [] },
  {
    id: "cafe",
    name: "Café en grano",
    finished: false,
    unit: "kg",
    qty: 6.5,
    moves: [m("c1", "Compra", 5, "Hoy 8:10", { amount: 142000 })],
  },
  {
    id: "azucar",
    name: "Azúcar",
    finished: false,
    unit: "kg",
    qty: 2,
    moves: [m("d1", "Compra", 5, "Hoy 10:02", { amount: 21000, pending: true })],
  },
  {
    id: "tapas",
    name: "Tapas de 12 oz",
    finished: false,
    unit: "unit",
    qty: 40,
    moves: [m("e1", "Entrada manual", 200, "Hoy 10:15", { pending: true })],
  },
  { id: "cacao", name: "Cacao en polvo", finished: false, unit: "g", qty: 800, moves: [] },
  { id: "jarabe", name: "Jarabe de vainilla", finished: false, unit: "l", qty: 1.2, moves: [] },
  {
    id: "brownie",
    name: "Brownie",
    finished: true,
    unit: "unit",
    qty: 9,
    moves: [m("f1", "Devolución", 1, "Ayer 15:20", { reason: "Cliente lo devolvió sin abrir" })],
  },
  { id: "galleta", name: "Galleta de avena", finished: true, unit: "unit", qty: 14, moves: [] },
  { id: "pandebono", name: "Pandebono", finished: true, unit: "unit", qty: 24, moves: [] },
  { id: "termo", name: "Termo 350 ml", finished: true, unit: "unit", qty: 6, moves: [] },
];

export const unitLabel = (u: Unit) => (u === "unit" ? "u" : u);
export const qtyText = (qty: number, unit: Unit) =>
  `${new Intl.NumberFormat("es-CO", { maximumFractionDigits: 2 }).format(qty)} ${unitLabel(unit)}`;
export const signed = (qty: number, unit: Unit) =>
  `${qty > 0 ? "+" : "−"} ${qtyText(Math.abs(qty), unit)}`;
const norm = (s: string) =>
  s
    .toLocaleLowerCase("es")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "");
export const matches = (item: Item, q: string) => norm(item.name).includes(norm(q.trim()));

let seq = 0;
export function useStock(online: boolean) {
  const [items, setItems] = useState(seed);
  const [notice, setNotice] = useState("");
  const change = (id: string, fn: (item: Item) => Item) =>
    setItems((list) => list.map((item) => (item.id === id ? fn(item) : item)));

  const out = items.filter((item) => item.qty === 0);
  const pending = items.flatMap((item) =>
    item.moves.filter((mv) => mv.pending).map((mv) => ({ item, move: mv })),
  );

  return {
    items,
    out,
    pending,
    notice,
    clearNotice: () => setNotice(""),
    say: setNotice,
    // Entries are drafts first: offline they stay «Por sincronizar» and the balance does not move.
    record(id: string, qty: number, amount?: number) {
      const move = m(`n${++seq}`, amount ? "Compra" : "Entrada manual", qty, "Ahora", {
        amount,
        pending: !online,
      });
      change(id, (item) => ({
        ...item,
        qty: online ? item.qty + qty : item.qty,
        moves: [move, ...item.moves],
      }));
      setNotice(
        online
          ? "Entrada registrada. El saldo ya cambió."
          : "Entrada guardada en este celular. El saldo cambia al sincronizar.",
      );
    },
    sync(id: string, moveId: string) {
      if (!online) return;
      change(id, (item) => {
        const move = item.moves.find((mv) => mv.id === moveId);
        if (!move?.pending) return item;
        return {
          ...item,
          qty: item.qty + move.qty,
          moves: item.moves.map((mv) => (mv.id === moveId ? { ...mv, pending: false } : mv)),
        };
      });
      setNotice("Entrada sincronizada.");
    },
    adjust(id: string, kind: AdjustKind, qty: number, reason: string) {
      const delta = kind === "Merma" ? -qty : qty;
      change(id, (item) => ({
        ...item,
        qty: Math.max(0, item.qty + delta),
        moves: [m(`n${++seq}`, kind, delta, "Ahora", { reason }), ...item.moves],
      }));
      setNotice(
        kind === "Merma"
          ? "Merma registrada. Las reservas y ventas no se cambiaron."
          : kind === "Devolución"
            ? "Devolución física registrada. No se generó un reembolso."
            : "Sobrante físico conciliado con las existencias.",
      );
    },
  };
}
export type Stock = ReturnType<typeof useStock>;

// «Ahora» > «Hoy 10:15» > «Ayer 17:40» > older. Enough to order a demo ledger.
export function recency(at: string) {
  const [day, time = "0:0"] = at.split(" ");
  const [h, min] = time.split(":").map(Number);
  const minutes = Number.isNaN(h) ? 0 : h * 60 + min;
  return day === "Ahora" ? 1e9 : day === "Hoy" ? 1e6 + minutes : day === "Ayer" ? 5e5 + minutes : 0;
}
export const dayGroup = (at: string) =>
  at === "Ahora" || at.startsWith("Hoy") ? "Hoy" : at.startsWith("Ayer") ? "Ayer" : "Antes";

// «Hoy» / «Ayer» / «Lun 7»: the day a movement belongs to, as the ledger shows it.
export const dayLabel = (at: string) => (dayGroup(at) === "Antes" ? at : dayGroup(at));
// «Hoy 10:15» → «10:15»; «Ahora» stays; dated-only entries have no time.
export const timeOf = (at: string) => (at === "Ahora" ? "Ahora" : (/\d+:\d+/.exec(at)?.[0] ?? ""));
export const entryKinds: readonly MoveKind[] = ["Compra", "Entrada manual"];
