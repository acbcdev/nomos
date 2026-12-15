import { useState } from "react";

// Demo gastos for Café Laurel. Rules kept from production (src/expenses/Expenses.tsx):
// importe > 0 and concepto are required; comprobante is optional (JPG/PNG/WebP/PDF, ≤ 5 MB) and stays on the
// phone until it uploads; «pagado desde la caja» needs an open caja + «Cobrar en efectivo»; offline the gasto is
// a draft «Por sincronizar»; linking needs «Operar Inventario», is one-to-one, only between synced records,
// and never counts the importe, the stock or the caja a second time.
export type Role = "all" | "closed" | "only" | "none" | "empty";
export const roles: readonly [Role, string][] = [
  ["all", "Gastos, caja e Inventario"],
  ["closed", "Caja cerrada"],
  ["only", "Solo Gastos"],
  ["none", "Sin permiso de Gastos"],
  ["empty", "Sin gastos aún"],
];

export type Expense = {
  id: string;
  amount: number;
  concept: string;
  at: string; // «Hoy 10:15», «Ayer 16:30», «Lun 7 11:20»
  who: string;
  receipt?: string;
  cash?: boolean; // paid from the open caja
  pending?: boolean; // draft on this phone
  purchase?: string; // linked Inventario entry
  ago?: number; // days before «Hoy» (0 when missing): what the month navigator groups by
};
// An Inventario entry (Compra / Entrada manual) a gasto can be linked to. Same ones as inventario/data.ts.
export type Purchase = {
  id: string;
  item: string;
  qty: string;
  amount?: number;
  at: string;
  pending?: boolean;
};

const e = (
  id: string,
  concept: string,
  amount: number,
  at: string,
  extra: Partial<Expense> = {},
): Expense => ({ id, concept, amount, at, who: "Camila Gómez", ...extra });

// Calendar for the demo: «Hoy» is Thursday 10 December 2026 (see marco/demo.ts).
const DAYS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const dateOf = (ago: number) => new Date(2026, 11, 10 - ago);
export const dayText = (ago: number) => {
  if (ago === 0) return "Hoy";
  if (ago === 1) return "Ayer";
  const d = dateOf(ago);
  return `${DAYS[d.getDay()]} ${d.getDate()}${d.getMonth() === 11 ? "" : ` ${MONTHS[d.getMonth()]}`}`;
};
export const monthOf = (ago = 0) => {
  const label = dateOf(ago).toLocaleDateString("es-CO", { month: "long", year: "numeric" });
  return label[0].toUpperCase() + label.slice(1);
};

// Older history so the list has real volume: ~70 more gastos over the previous 45 days. Deterministic.
const pool: [string, number][] = [
  ["Pago a Panadería Norte", 48000],
  ["Leche entera, 20 l", 62000],
  ["Compra de hielo", 24000],
  ["Café en grano, 5 kg", 142000],
  ["Productos de limpieza", 26500],
  ["Gas para la estufa", 52000],
  ["Bolsas para llevar", 32000],
  ["Azúcar, 5 kg", 21000],
  ["Servilletas", 18500],
  ["Transporte de mercancía", 35000],
  ["Mantenimiento de la nevera", 120000],
  ["Frutas para jugos", 44000],
];
const history = (): Expense[] => {
  const list: Expense[] = [];
  let n = 0;
  for (let ago = 5; ago <= 50; ago++) {
    const count = 1 + (ago % 3 === 0 ? 1 : 0) + (ago % 9 === 0 ? 1 : 0);
    const day: [number, Expense][] = [];
    for (let k = 0; k < count; k++) {
      const [concept, base] = pool[(ago * 5 + k * 3) % pool.length];
      const hour = 8 + ((ago + k * 3) % 10);
      const minute = [5, 25, 45][(ago + k) % 3];
      const time = `${hour}:${String(minute).padStart(2, "0")}`;
      n++;
      day.push([
        hour * 60 + minute,
        e(`h${n}`, concept, base + ((ago * 13 + k) % 5) * 500, `${dayText(ago)} ${time}`, {
          ago,
          who: n % 4 === 0 ? "Mateo Ruiz" : "Camila Gómez",
          receipt: (ago + k) % 3 === 0 ? undefined : `comprobante-${n}.jpg`,
          cash: (ago + k) % 4 === 0,
        }),
      ]);
    }
    list.push(...day.sort((a, b) => b[0] - a[0]).map(([, x]) => x));
  }
  return list;
};

const seedExpenses = (): Expense[] => [
  e("g1", "Pago a Panadería Norte", 48000, "Hoy 10:15", {
    who: "Mateo Ruiz",
    receipt: "factura-panaderia.jpg",
    cash: true,
  }),
  e("g2", "Azúcar, 5 kg", 21000, "Hoy 10:02", { pending: true }),
  e("g3", "Compra de hielo", 24000, "Hoy 9:40", { cash: true }),
  e("g4", "Café en grano, 5 kg", 142000, "Hoy 8:10", { receipt: "recibo-cafe.pdf" }),
  e("g5", "Gas para la estufa", 52000, "Ayer 16:30", { ago: 1, receipt: "gas.jpg" }),
  e("g6", "Vasos de 12 oz, 100 u", 38000, "Lun 7 11:20", {
    ago: 3,
    receipt: "vasos.jpg",
    purchase: "p-vasos",
  }),
  e("g7", "Internet del mes", 90000, "Dom 6 9:00", { ago: 4, receipt: "factura-internet.pdf" }),
  e("g8", "Productos de limpieza", 26500, "Dom 6 8:30", { ago: 4 }),
  ...history(),
];
const purchases: Purchase[] = [
  { id: "p-cafe", item: "Café en grano", qty: "5 kg", amount: 142000, at: "Hoy 8:10" },
  { id: "p-azucar", item: "Azúcar", qty: "5 kg", amount: 21000, at: "Hoy 10:02", pending: true },
  { id: "p-tapas", item: "Tapas de 12 oz", qty: "200 u", at: "Hoy 10:15", pending: true },
  { id: "p-vasos", item: "Vasos de 12 oz", qty: "100 u", amount: 38000, at: "Lun 7" },
];

// «Hoy 10:15» → { day: "Hoy", time: "10:15" }; «Lun 7 11:20» → { day: "Lun 7", time: "11:20" }.
export function when(at: string) {
  const time = /\d+:\d+$/.exec(at)?.[0] ?? "";
  const day = at.replace(/\s*\d+:\d+$/, "");
  return { day: day === "Ahora" ? "Hoy" : day, time: at === "Ahora" ? "Ahora" : time };
}
export const FILE_ERROR =
  "El comprobante debe ser una imagen JPG, PNG o WebP, o un PDF de hasta 5 MB.";
export const receiptOk = (file: File) =>
  file.size <= 5 * 1024 * 1024 &&
  ["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(file.type);

let seq = 0;
export function useGastos(online: boolean, role: Role) {
  const [expenses, setExpenses] = useState(() => (role === "empty" ? [] : seedExpenses()));
  const [cash, setCash] = useState(262500); // «efectivo esperado» of the open caja
  const [notice, setNotice] = useState("");

  const pending = expenses.filter((x) => x.pending);
  const purchaseOf = (x: Expense) => purchases.find((p) => p.id === x.purchase);
  // Synced entries nobody has linked yet: the only ones the linker offers.
  const free = purchases.filter((p) => !p.pending && !expenses.some((x) => x.purchase === p.id));
  // Synced gastos nobody has linked yet.
  const unlinked = expenses.filter((x) => !x.pending && !x.purchase);

  return {
    expenses,
    pending,
    purchases,
    free,
    unlinked,
    purchaseOf,
    cash,
    notice,
    clearNotice: () => setNotice(""),
    say: setNotice,
    add(input: { amount: number; concept: string; receipt?: string; cash: boolean }) {
      const gasto = e(`n${++seq}`, input.concept, input.amount, "Ahora", {
        receipt: input.receipt,
        cash: input.cash,
        pending: !online,
      });
      setExpenses((list) => [gasto, ...list]);
      if (online && input.cash) setCash((c) => c - input.amount);
      setNotice(
        online
          ? input.cash
            ? "Gasto registrado y salida de caja guardada."
            : "Gasto registrado."
          : "Gasto guardado en este celular. Pendiente de sincronizar.",
      );
    },
    sync(ids: string[]) {
      if (!online) return;
      for (const x of expenses.filter((x) => ids.includes(x.id) && x.pending))
        if (x.cash) setCash((c) => c - x.amount);
      setExpenses((list) => list.map((x) => (ids.includes(x.id) ? { ...x, pending: false } : x)));
      setNotice(ids.length === 1 ? "Gasto sincronizado." : "Sincronización manual terminada.");
    },
    link(expenseId: string, purchaseId: string) {
      setExpenses((list) =>
        list.map((x) => (x.id === expenseId ? { ...x, purchase: purchaseId } : x)),
      );
      setNotice(
        "Gasto y entrada vinculados. El vínculo no registra otro gasto, existencia o salida.",
      );
    },
  };
}
export type Gastos = ReturnType<typeof useGastos>;
