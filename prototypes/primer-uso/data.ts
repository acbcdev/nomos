import { useState } from "react";
import type { Payment, Receipt } from "../inicio/salon";

// Demo state for a business right after creation. Production defaults: module "pedidos" only,
// no products, no tables, register closed. A first sale needs a product and an open register.
export type Product = { name: string; price: number; byAmount: boolean };
const OFFLINE = "Guardar necesita conexión.";

export function useStart(online: boolean) {
  const [products, setProducts] = useState<Product[]>([]);
  const [tables, setTables] = useState<number | null>(null); // null = not answered, 0 = no tables
  const [opening, setOpening] = useState<number | null>(null);
  const [draft, setDraft] = useState<[string, number][]>([]);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [sales, setSales] = useState<Receipt[]>([]);

  return {
    products,
    tables,
    opening,
    draft,
    receipt,
    sales,
    online,
    ready: products.length > 0 && opening !== null,
    // Each write returns the error to show, or null when saved.
    addProduct(name: string, price: number, byAmount = false): string | null {
      const clean = name.trim();
      if (!online) return OFFLINE;
      if (!clean) return "Escribe un nombre.";
      if (!byAmount && price <= 0) return "Escribe un precio.";
      if (products.some((p) => p.name.toLowerCase() === clean.toLowerCase()))
        return "Ya está en el catálogo.";
      setProducts((all) => [...all, { name: clean, price, byAmount }]);
      return null;
    },
    // Approving a draft writes it all at once.
    importProducts: (list: Product[]) => setProducts((all) => [...all, ...list]),
    removeProduct: (name: string) => setProducts((all) => all.filter((p) => p.name !== name)),
    saveTables(count: number): string | null {
      if (!online) return OFFLINE;
      setTables(count);
      return null;
    },
    openRegister(amount: number): string | null {
      if (!online) return "Abrir caja necesita conexión.";
      setOpening(amount);
      return null;
    },
    add: (name: string, price: number) => setDraft((d) => [...d, [name, price]]),
    discard: () => setDraft([]),
    charge: () => {},
    chargeDraft(payment: Payment) {
      const lines = grouped(draft);
      const done: Receipt = {
        ...payment,
        name: "Venta directa",
        code: `#000${sales.length + 1}`,
        lines,
        total: lines.reduce((sum, [, p]) => sum + p, 0),
      };
      setSales((all) => [done, ...all]);
      setReceipt(done);
      setDraft([]);
    },
    clearReceipt: () => setReceipt(null),
  };
}
export type Start = ReturnType<typeof useStart>;

// "2 × Capuchino"
export function grouped(draft: [string, number][]): [string, number][] {
  const by = new Map<string, [number, number]>();
  for (const [name, price] of draft) {
    const [qty, total] = by.get(name) ?? [0, 0];
    by.set(name, [qty + 1, total + price]);
  }
  return [...by].map(([name, [qty, total]]) => [`${qty} × ${name}`, total]);
}
