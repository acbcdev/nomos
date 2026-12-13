import { useCallback, useEffect, useState } from "react";
import { areas, money } from "../marco/demo";

// "Pedidos" becomes "Encargos" (orders delivered later). Mesas owns every sale of the shift.
// ponytail: keeps marco's `pedidos` id so Link/areaHref types still fit; only the label changes.
const label = { pedidos: "Encargos" } as Record<string, string>;
const order = ["inicio", "mesas", "pedidos"];
export const navAreas = areas
  .map((area) => ({ ...area, label: label[area.id] ?? area.label }))
  .sort(
    (a, b) => (order.indexOf(a.id) + 1 || 99) - (order.indexOf(b.id) + 1 || 99),
  ) as unknown as typeof areas;
export const service = navAreas.filter(({ group }) => group === "servicio");
export const management = navAreas.filter(({ group }) => group === "gestion");

export type Status = "En servicio" | "En preparación" | "Por cobrar";
export type Ticket = {
  code: string;
  name: string;
  table?: string;
  time: string;
  status: Status;
  items: [string, number][];
};
export const tone = {
  "Por cobrar": "warn",
  "En preparación": "info",
  "En servicio": "ok",
} as const;
export const totalOf = (ticket: Ticket) => ticket.items.reduce((sum, [, price]) => sum + price, 0);

export const products: [string, number][] = [
  ["Americano", 7000],
  ["Latte", 10000],
  ["Croissant", 12400],
];

const initial: Ticket[] = [
  {
    code: "#0143",
    name: "Mesa 07",
    table: "Mesa 07",
    time: "10:55",
    status: "En servicio",
    items: [
      ["1 × Chocolate caliente", 9500],
      ["1 × Pandebono", 4000],
    ],
  },
  {
    code: "#0142",
    name: "Mesa 04",
    table: "Mesa 04",
    time: "10:42",
    status: "Por cobrar",
    items: [
      ["2 × Capuchino", 19000],
      ["2 × Tostada de aguacate", 29500],
    ],
  },
  {
    code: "#0140",
    name: "Mesa 02",
    table: "Mesa 02",
    time: "10:28",
    status: "En servicio",
    items: [
      ["3 × Latte", 30000],
      ["3 × Croissant", 37200],
    ],
  },
];

// Payment methods the business turned on in Configuración (prototype: all of them).
// Only Efectivo goes into the drawer; the rest are verified by hand and categorized.
export const methods = ["Efectivo", "Nequi", "Bre-B", "Tarjeta"] as const;
export type Method = (typeof methods)[number];
export type Payment = { method: Method; received: number; reference?: string };

// Direct sale = a ticket charged on the spot. No account stays open.
export type Sold = { code: string; time: string; method: Method; items: [string, number][] };
const initialSold: Sold[] = [
  { code: "#0141", time: "10:36", method: "Nequi", items: [["2 × Cold brew", 22000]] },
  {
    code: "#0139",
    time: "10:21",
    method: "Efectivo",
    items: [
      ["1 × Americano", 7000],
      ["1 × Pan de chocolate", 9000],
    ],
  },
];
// What was just charged, so a charge UI can show the receipt after the account closes.
export type Receipt = Payment & {
  name: string;
  code: string;
  lines: [string, number][];
  total: number;
};

export const soldTotal = (sold: Sold) => sold.items.reduce((sum, [, price]) => sum + price, 0);

// Draft lines grouped by product: "2 × Latte".
export const draftLines = (draft: string[]): [string, number][] =>
  products
    .filter(([name]) => draft.includes(name))
    .map(([name, price]) => {
      const qty = draft.filter((n) => n === name).length;
      return [`${qty} × ${name}`, qty * price];
    });

export const encargos = [
  {
    code: "E-018",
    who: "Laura Ríos",
    what: "3 tortas de zanahoria",
    when: "Sábado 12 · 10:00",
    total: 135000,
    paid: 40000,
  },
  {
    code: "E-019",
    who: "Oficina Calle 10",
    what: "50 pandebonos y 2 termos de café",
    when: "Lunes 14 · 7:00",
    total: 150000,
    paid: 0,
  },
  {
    code: "E-020",
    who: "Martín Díaz",
    what: "Torta de cumpleaños, 20 porciones",
    when: "Viernes 18 · 16:00",
    total: 180000,
    paid: 90000,
  },
];

function now() {
  // ponytail: fixed clock that matches the demo morning shift.
  return "11:05";
}

// One shared shift for Inicio and Mesas, so a sale opened on Inicio is there in Mesas.
export function useSalon() {
  const [tickets, setTickets] = useState(initial);
  const [selected, setSelected] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [next, setNext] = useState(144);
  const [sold, setSold] = useState(initialSold);
  const [draft, setDraft] = useState<string[] | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  // Every charge of the shift (tables and direct), for the per-method breakdown.
  const [paid, setPaid] = useState(
    initialSold.map((t) => ({ method: t.method, total: soldTotal(t) })),
  );
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(""), 2600);
    return () => clearTimeout(timer);
  }, [message]);
  // Stable: Shell resets the selection with it in an effect.
  const select = useCallback((code: string | null) => {
    setSelected(code);
    setReceipt(null);
    if (code) setDraft(null);
  }, []);
  const cancelDraft = useCallback(() => setDraft(null), []);
  const clearReceipt = useCallback(() => setReceipt(null), []);
  const update = (code: string, change: (ticket: Ticket) => Ticket) =>
    setTickets((all) => all.map((ticket) => (ticket.code === code ? change(ticket) : ticket)));

  function create(name: string, table?: string) {
    const code = `#0${next}`;
    setNext((n) => n + 1);
    setTickets((all) => [
      { code, name, table, time: now(), status: "En servicio", items: [] },
      ...all,
    ]);
    setSelected(code);
    setDraft(null);
    setMessage(`${name}: cuenta abierta`);
  }

  return {
    tickets,
    selected: tickets.find(({ code }) => code === selected) ?? null,
    message,
    byTable: (table: string) => tickets.find((ticket) => ticket.table === table),
    sold,
    paid,
    draft,
    receipt,
    clearReceipt,
    select,
    openTable: (table: string) => create(table, table),
    newDirect: () => {
      setSelected(null);
      setReceipt(null);
      setDraft([]);
    },
    addDraft: (name: string) => setDraft((d) => [...(d ?? []), name]),
    cancelDraft,
    chargeDraft: (payment: Payment) => {
      if (!draft?.length) return;
      const lines = draftLines(draft);
      const code = `#0${next}`;
      const total = lines.reduce((s, [, p]) => s + p, 0);
      setNext((n) => n + 1);
      setSold((all) => [{ code, time: now(), method: payment.method, items: lines }, ...all]);
      setPaid((all) => [...all, { method: payment.method, total }]);
      setDraft(null);
      setReceipt({ ...payment, name: "Venta directa", code, lines, total });
      setMessage(`Ticket ${code} cobrado · ${payment.method} · ${money(total)}`);
    },
    add: (code: string, [name, price]: [string, number]) =>
      update(code, (ticket) => ({ ...ticket, items: [...ticket.items, [`1 × ${name}`, price]] })),
    requestBill: (code: string) => update(code, (ticket) => ({ ...ticket, status: "Por cobrar" })),
    charge: (code: string, payment: Payment) => {
      const ticket = tickets.find((t) => t.code === code);
      setTickets((all) => all.filter((t) => t.code !== code));
      setSelected(null);
      if (!ticket) return;
      setPaid((all) => [...all, { method: payment.method, total: totalOf(ticket) }]);
      setReceipt({
        ...payment,
        name: ticket.name,
        code,
        lines: ticket.items,
        total: totalOf(ticket),
      });
      setMessage(`${ticket.name} cobrada · ${payment.method} · ${money(totalOf(ticket))}`);
    },
  };
}
export type Salon = ReturnType<typeof useSalon>;
