import { useState } from "react";
import type { Start } from "./data";

// SIMULATED reading: any source returns the same sample list. What is being tested is the review,
// which must work the same for a photo, a file, pasted text or an agent.
// Rules taken from the MVP AI decisions: reading only proposes, a missing value is flagged and never
// invented, and nothing is written until the person approves.
export type Row = {
  id: string;
  name: string;
  price: number; // 0 = not known
  byAmount: boolean;
  doubt?: { why: string; options?: number[] };
};
export const sheet: readonly { id: string; text: string; price: string; smudged?: boolean }[] = [
  { id: "cap", text: "Capuchino", price: "9.500" },
  { id: "lat", text: "Latte", price: "10.500" },
  { id: "col", text: "Cold brew", price: "11.000" },
  { id: "cho", text: "Chocolate", price: "9.000 / 8.500" },
  { id: "tos", text: "Tostada aguacate", price: "14.750" },
  { id: "pan", text: "Pandebono", price: "3.500" },
  { id: "tor", text: "Torta zanahoria", price: "8.500", smudged: true },
  { id: "bre", text: "Pan del día", price: "lo que pida" },
];
const proposal: Row[] = [
  { id: "cap", name: "Capuchino", price: 9500, byAmount: false },
  { id: "lat", name: "Latte", price: 10500, byAmount: false },
  { id: "col", name: "Cold brew", price: 11000, byAmount: false },
  {
    id: "cho",
    name: "Chocolate",
    price: 0,
    byAmount: false,
    doubt: { why: "Hay dos precios", options: [9000, 8500] },
  },
  { id: "tos", name: "Tostada aguacate", price: 14750, byAmount: false },
  { id: "pan", name: "Pandebono", price: 3500, byAmount: false },
  {
    id: "tor",
    name: "Torta zanahoria",
    price: 0,
    byAmount: false,
    doubt: { why: "No se lee el precio" },
  },
  { id: "bre", name: "Pan del día", price: 0, byAmount: true },
];
export const TABLES = 6;

export type Kind = "foto" | "archivo" | "texto" | "agente";
export const kindOf = (file: File): Kind => (file.type.startsWith("image/") ? "foto" : "archivo");

export type Phase = "empty" | "reading" | "draft" | "failed" | "done";
export const ready = (r: Row) => !!r.name.trim() && (r.byAmount || r.price > 0);

export function useImport(start: Start, initial: Phase, first: Kind = "foto") {
  const [source, setSource] = useState(first);
  const [phase, setPhase] = useState<Phase>(initial);
  const [rows, setRows] = useState(proposal);
  const [tables, setTables] = useState(TABLES);
  const good = rows.filter(ready);
  return {
    phase,
    source,
    rows,
    tables,
    good,
    pending: rows.filter((r) => !ready(r)),
    online: start.online,
    read(kind: Kind) {
      if (!start.online) return;
      setSource(kind);
      setPhase("reading");
      setTimeout(() => setPhase("draft"), 1600);
    },
    restart: () => setPhase("empty"),
    set: (id: string, patch: Partial<Row>) =>
      setRows((all) => all.map((r) => (r.id === id ? { ...r, ...patch, doubt: undefined } : r))),
    drop: (id: string) => setRows((all) => all.filter((r) => r.id !== id)),
    setTables,
    approve() {
      if (!start.online || !good.length) return false;
      start.importProducts(good.map(({ name, price, byAmount }) => ({ name, price, byAmount })));
      start.saveTables(tables);
      setPhase("done");
      return true;
    },
  };
}
export type Import = ReturnType<typeof useImport>;
