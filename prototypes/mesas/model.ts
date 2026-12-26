import { useEffect, useState } from "react";
import type { Payment, Receipt } from "../inicio/salon";
import type { Flow } from "./flows";

export const states = [
  ["default", "En curso"],
  ["empty", "Sin cuentas"],
  ["offline", "Sin conexión"],
  ["error", "Error al guardar"],
  ["nocash", "Sin caja abierta"],
  ["loading", "Cargando"],
  ["overflow", "Turno lleno"],
] as const;
export type StateId = (typeof states)[number][0];

export type Product = { name: string; price: number; category: string; byAmount?: boolean };
export const products: Product[] = [
  { name: "Americano", price: 7000, category: "Café" },
  { name: "Latte", price: 10000, category: "Café" },
  { name: "Capuchino", price: 9500, category: "Café" },
  { name: "Cold brew", price: 11000, category: "Café" },
  { name: "Chocolate caliente", price: 9500, category: "Otras bebidas" },
  { name: "Limonada de coco", price: 12000, category: "Otras bebidas" },
  { name: "Croissant", price: 12400, category: "Comida" },
  { name: "Pandebono", price: 4000, category: "Comida" },
  { name: "Tostada de aguacate", price: 14750, category: "Comida" },
  { name: "Pan surtido", price: 0, category: "Comida", byAmount: true },
];
export const categories = ["Frecuentes", "Café", "Otras bebidas", "Comida"];
export const frequent = ["Latte", "Americano", "Croissant", "Capuchino", "Pandebono"];

// ready and delivered are separate counts of the same line, as in the real movements.
export type Line = {
  id: number;
  name: string;
  qty: number;
  total: number;
  ready: number;
  delivered: number;
  byAmount?: boolean;
  local?: boolean;
};
export type Draft = { name: string; qty: number; total: number; byAmount?: boolean };
/** One person's share of an account paid in equal parts. */
export type Part = { total: number; method?: Payment["method"] };
export type Account = {
  parts?: Part[];
  id: number;
  table: string;
  name: string;
  time: string;
  paid: boolean;
  lines: Line[];
  draft: Draft[];
};

export type Attention = "deliver" | "pay" | "prepare" | "capture";
export const attention: Record<Attention, { label: string; tone: string }> = {
  deliver: { label: "Listo para servir", tone: "ok" },
  pay: { label: "Por cobrar", tone: "warn" },
  prepare: { label: "Por preparar", tone: "info" },
  capture: { label: "Recién abierta", tone: "none" },
};
export const order: Attention[] = ["deliver", "pay", "prepare", "capture"];

// ponytail: fixed demo clock, same as the Inicio shift.
export const waiting = (time: string) => {
  const [h, min] = time.split(":").map(Number);
  const mins = 11 * 60 + 5 - (h * 60 + min);
  return mins > 0 ? `${mins} min` : "ahora";
};
export const totalOf = (a: Account) => a.lines.reduce((s, l) => s + l.total, 0);
export const units = (a: Account) => a.lines.reduce((s, l) => s + l.qty - l.delivered, 0);
export const readyUnits = (a: Account) => a.lines.reduce((s, l) => s + l.ready, 0);

export function attentionOf(a: Account, payFirst: boolean): Attention {
  if (!a.lines.length) return "capture";
  if ((!payFirst || a.paid) && readyUnits(a)) return "deliver";
  if (!a.paid && (payFirst || !units(a))) return "pay";
  return "prepare";
}

let seq = 100;
const line = (name: string, qty: number, ready = 0, delivered = qty): Line => ({
  id: seq++,
  name,
  qty,
  total: qty * products.find((p) => p.name === name)!.price,
  ready,
  delivered,
});
const account = (table: string, name: string, time: string, lines: Line[]): Account => ({
  id: seq++,
  table,
  name,
  time,
  paid: false,
  lines,
  draft: [],
});

function seed(state: StateId, flow: Flow): Account[] {
  if (state === "empty" || state === "nocash") return [];
  const list = [
    account("Mesa 02", "Cuenta 1", "10:28", [line("Latte", 3), line("Croissant", 3, 2, 1)]),
    account("Mesa 04", "Cuenta 1", "10:42", [line("Capuchino", 2), line("Tostada de aguacate", 2)]),
    account("Mesa 07", "Andrés", "10:55", [
      line("Chocolate caliente", 1, 0, 0),
      line("Pandebono", 2, 0, 0),
    ]),
    account("Mesa 07", "Sofía", "10:57", [line("Cold brew", 1, 1, 0)]),
  ];
  if (state === "overflow") {
    list[0].name = "Oficina de la Calle 10, reunión de planeación trimestral";
    list[0].lines.push(...products.filter((p) => !p.byAmount).map((p) => line(p.name, 12, 4, 6)));
    for (const [i, table] of [
      "Mesa 01",
      "Mesa 03",
      "Mesa 05",
      "Mesa 06",
      "Mesa 08",
      "Mesa 09",
    ].entries())
      list.push(
        account(table, "Cuenta 1", `11:0${i}`, [
          line(products[i].name, 14 + i, i % 3, i % 2 ? 14 + i : 0),
        ]),
      );
  }
  list.forEach((a, i) => {
    // Pay first: nothing is prepared until the account is charged.
    if (flow.timing === "before_service") {
      a.paid = i === 0;
      if (!a.paid) a.lines = a.lines.map((l) => ({ ...l, ready: 0, delivered: 0 }));
    }
    if (!flow.tracking) a.lines = a.lines.map((l) => ({ ...l, ready: 0, delivered: l.qty }));
  });
  return list;
}

export function useService(state: StateId, offline: boolean, flow: Flow) {
  const [accounts, setAccounts] = useState(() => seed(state, flow));
  const [selected, setSelected] = useState<number | null>(null);
  const [paying, setPaying] = useState<number | null>(null);
  const [share, setShare] = useState<{ parts: Part[]; index: number } | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [message, setMessage] = useState("");
  const [charged, setCharged] = useState<{ method: Payment["method"]; total: number }[]>([]);
  const [error, setError] = useState("");
  // Held so it can be reviewed; the floor plan is already known, only the accounts are pending.
  const loading = state === "loading";
  const [failed, setFailed] = useState(false);
  const payFirst = flow.timing === "before_service";
  const noCash = state === "nocash";

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(""), 2600);
    return () => clearTimeout(timer);
  }, [message]);

  const patch = (id: number, change: (a: Account) => Account) =>
    setAccounts((all) => all.map((a) => (a.id === id ? change(a) : a)));
  // A paid account with everything delivered leaves the table.
  const settle = (all: Account[]) => all.filter((a) => !(a.paid && a.lines.length && !units(a)));

  const stage = (id: number, p: Product, amount?: number) =>
    patch(id, (a) => {
      const found = !p.byAmount && a.draft.find((d) => d.name === p.name);
      const total = amount ?? p.price;
      return {
        ...a,
        draft: found
          ? a.draft.map((d) => (d === found ? { ...d, qty: d.qty + 1, total: d.total + total } : d))
          : [...a.draft, { name: p.name, qty: 1, total, byAmount: p.byAmount }],
      };
    });

  return {
    state,
    offline,
    payFirst,
    tracking: flow.tracking,
    noCash,
    loading,
    accounts,
    message,
    charged,
    error,
    receipt,
    paying: accounts.find((a) => a.id === paying) ?? null,
    selected: accounts.find((a) => a.id === selected) ?? null,
    at: (table: string) => accounts.filter((a) => a.table === table),
    select: (id: number | null) => {
      setSelected(id);
      setError("");
    },
    open: (table: string) => {
      if (noCash) return;
      const next = account(
        table,
        `Cuenta ${accounts.filter((a) => a.table === table).length + 1}`,
        "11:05",
        [],
      );
      setAccounts((all) => [...all, next]);
      setSelected(next.id);
      return next.id;
    },
    stage,
    rename: (id: number, name: string) => patch(id, (a) => ({ ...a, name })),
    unstage: (id: number, name: string, index: number) =>
      patch(id, (a) => ({
        ...a,
        draft: a.draft.flatMap((d, i) =>
          i !== index || d.name !== name
            ? [d]
            : d.qty > 1
              ? [{ ...d, qty: d.qty - 1, total: d.total - d.total / d.qty }]
              : [],
        ),
      })),
    commit: (id: number) => {
      if (state === "error" && !failed) {
        setFailed(true);
        setError("No se pudo guardar. Lo que ibas a agregar sigue aquí.");
        return;
      }
      setError("");
      patch(id, (a) => ({
        ...a,
        lines: [
          ...a.lines,
          ...a.draft.map((d) => ({
            ...d,
            id: seq++,
            ready: 0,
            delivered: flow.tracking ? 0 : d.qty,
            local: offline,
          })),
        ],
        draft: [],
      }));
      setMessage(offline ? "Guardado sin conexión" : "Agregado a la cuenta");
    },
    prepare: (id: number, lineId: number | null, count?: number) =>
      patch(id, (a) => ({
        ...a,
        lines: a.lines.map((l) => {
          if (lineId !== null && l.id !== lineId) return l;
          const n = count ?? l.qty - l.ready - l.delivered;
          return { ...l, ready: l.ready + n };
        }),
      })),
    deliver: (id: number, lineId: number | null, count?: number) => {
      setAccounts((all) =>
        settle(
          all.map((a) =>
            a.id !== id
              ? a
              : {
                  ...a,
                  lines: a.lines.map((l) => {
                    if (lineId !== null && l.id !== lineId) return l;
                    const n = count ?? l.ready;
                    return { ...l, ready: l.ready - n, delivered: l.delivered + n };
                  }),
                },
          ),
        ),
      );
    },
    move: (
      from: number,
      lineIds: number[],
      to: number | "new",
      units: Record<number, number> = {},
    ) => {
      const source = accounts.find((a) => a.id === from)!;
      const moved: Line[] = [];
      const kept = source.lines.flatMap((l) => {
        if (!lineIds.includes(l.id)) return [l];
        const qty = units[l.id] ?? l.qty;
        if (qty >= l.qty) {
          moved.push(l);
          return [];
        }
        const share = (value: number) => Math.floor((value * qty) / l.qty);
        // Round the running total, so neither side ends with more units served than it has.
        const delivered = share(l.delivered);
        const part = {
          ...l,
          id: seq++,
          qty,
          total: share(l.total),
          ready: share(l.ready + l.delivered) - delivered,
          delivered,
        };
        moved.push(part);
        return [
          {
            ...l,
            qty: l.qty - qty,
            total: l.total - part.total,
            ready: l.ready - part.ready,
            delivered: l.delivered - part.delivered,
          },
        ];
      });
      const target =
        to === "new"
          ? account(
              source.table,
              `Cuenta ${accounts.filter((a) => a.table === source.table).length + 1}`,
              "11:05",
              [],
            )
          : accounts.find((a) => a.id === to)!;
      setAccounts((all) =>
        [...all, ...(to === "new" ? [target] : [])].map((a) =>
          a.id === from
            ? { ...a, lines: kept }
            : a.id === target.id
              ? { ...a, lines: [...a.lines, ...moved] }
              : a,
        ),
      );
      setMessage(`Trasladado a ${target.name}`);
    },
    cancel: (id: number) => {
      setAccounts((all) => all.filter((a) => a.id !== id));
      setSelected(null);
      setMessage("Cuenta cancelada sin cobro");
    },
    pay: (id: number | null) => {
      setShare(null);
      setPaying(id);
    },
    share,
    payShare: (id: number, parts: Part[], index: number) => {
      setShare({ parts, index });
      setPaying(id);
    },
    // The two methods the approved charge sheet calls.
    cashier: {
      chargeDraft: () => {},
      charge: (_code: string, payment: Payment) => {
        const a = accounts.find((x) => x.id === paying);
        if (!a) return;
        if (share) {
          const parts = share.parts.map((p, i) =>
            i === share.index ? { ...p, method: payment.method } : p,
          );
          const { total } = share.parts[share.index];
          const paid = parts.every((p) => p.method);
          setReceipt({
            ...payment,
            name: `${a.table} · ${a.name}`,
            code: `#${a.id}`,
            lines: [[`Parte ${share.index + 1} de ${parts.length}`, total]],
            total,
          });
          setCharged((all) => [...all, { method: payment.method, total }]);
          setAccounts((all) => settle(all.map((x) => (x.id === a.id ? { ...x, parts, paid } : x))));
          setShare(null);
          setPaying(null);
          return;
        }
        setReceipt({
          ...payment,
          name: `${a.table} · ${a.name}`,
          code: `#${a.id}`,
          lines: a.lines.map((l) => [`${l.qty} × ${l.name}`, l.total]),
          total: totalOf(a),
        });
        setCharged((all) => [...all, { method: payment.method, total: totalOf(a) }]);
        setAccounts((all) => settle(all.map((x) => (x.id === a.id ? { ...x, paid: true } : x))));
        setPaying(null);
      },
    },
    clearReceipt: () => setReceipt(null),
  };
}
export type Service = ReturnType<typeof useService>;
