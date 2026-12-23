import { useState } from "react";
import { money } from "../marco/demo";

// Por revisar: the cases the system can't decide alone, taken from src/sales/SalesReviews.tsx.
// Rules kept: every decision needs a motivo (≤ 500) and stays in the history; resolving needs the
// network; «Revisar operaciones» sees and decides everything, and some choices also need the
// permission of the operation («Cobrar en efectivo», «Operar Pedidos»). «Abrir y preparar caja» alone
// only sees incomplete closes, read-only. Pending horas dudosas and reembolsos hold the cash close
// (cashSummary.time_review_pending / refund_review_pending).
export type Perm = "review" | "collect" | "orders" | "open";
export const permName: Record<Perm, string> = {
  review: "Revisar operaciones",
  collect: "Cobrar en efectivo",
  orders: "Operar Pedidos",
  open: "Abrir y preparar caja",
};

export const roles = [
  ["all", "Revisa, cobra y opera pedidos"],
  ["review", "Solo revisar operaciones"],
  ["open", "Solo abrir y preparar caja"],
  ["none", "Sin permiso de revisión"],
  ["empty", "Nada por revisar"],
] as const;
export type Role = (typeof roles)[number][0];
const permsOf: Record<Role, Perm[]> = {
  all: ["review", "collect", "orders", "open"],
  review: ["review"],
  open: ["open"],
  none: ["collect"],
  empty: ["review", "collect", "orders", "open"],
};
// The caja prototype's own roles, so its card matches who is active here.
export const cajaRoleOf = {
  all: "all",
  review: "none",
  open: "open",
  none: "collect",
  empty: "all",
} as const;

export type Kind = "reembolso" | "hora" | "cobro" | "vigencia" | "cierre";
export const kindName: Record<Kind, string> = {
  reembolso: "Reembolso repetido",
  hora: "Hora dudosa",
  cobro: "Cobro repetido",
  vigencia: "Fuera de vigencia",
  cierre: "Cierre incompleto",
};
export type Field = {
  key: string;
  label: string;
  type: "money" | "number" | "datetime";
  initial: string;
};
export type Choice = { id: string; label: string; effect: string; needs?: Perm; fields?: Field[] };
export type Case = {
  id: string;
  caja?: string;
  kind: Kind;
  title: string;
  when: string;
  blocks: boolean;
  question: string;
  why: string;
  facts: [string, string][];
  choices: Choice[];
};
export type Done = {
  id: string;
  kind: Kind;
  title: string;
  choice: string;
  reason: string;
  by: string;
  at: string;
};

const seed: Case[] = [
  {
    id: "r1",
    kind: "reembolso",
    title: "Mesa 2 · Cuenta #0131",
    when: "Hoy · 9:43",
    blocks: true,
    question: "¿Se devolvió el dinero una vez o dos?",
    why: "Camila Gómez y Andrés Ruiz registraron cada uno una devolución del mismo cobro.",
    facts: [
      ["Cobro", `${money(36000)} · Efectivo`],
      ["Devolución de Camila Gómez", `${money(12000)} · Capuchino frío · 9:41`],
      ["Devolución de Andrés Ruiz", `${money(12000)} · Capuchino frío · 9:43`],
    ],
    choices: [
      {
        id: "dup-late",
        label: "Fue una sola: anular la de Andrés Ruiz",
        effect:
          "Queda una devolución de $ 12.000. La de Andrés Ruiz sigue en el historial como duplicada.",
        needs: "collect",
      },
      {
        id: "dup-early",
        label: "Fue una sola: anular la de Camila Gómez",
        effect:
          "Queda una devolución de $ 12.000. La de Camila Gómez sigue en el historial como duplicada.",
        needs: "collect",
      },
      {
        id: "two",
        label: "Fueron dos devoluciones",
        effect: "Las dos se conservan: salen $ 24.000 de la caja.",
        needs: "collect",
      },
    ],
  },
  {
    id: "h1",
    kind: "hora",
    title: "Venta directa #0127",
    when: "Hoy · 8:12",
    blocks: true,
    question: "¿A qué hora se cobró?",
    why: "La hora que registró Andrés Ruiz y la de llegada difieren en más de cinco minutos.",
    facts: [
      ["Cobro", `${money(14000)} · Efectivo · Andrés Ruiz`],
      ["Hora registrada", "8:12"],
      ["Llegó al servidor", "9:58"],
    ],
    choices: [
      {
        id: "keep",
        label: "Dejar 8:12, la hora registrada",
        effect: "Se confirma la hora registrada.",
      },
      {
        id: "fix",
        label: "Corregir la hora",
        effect: "La venta queda con la hora corregida; la original sigue en el historial.",
        fields: [
          {
            key: "time",
            label: "Fecha y hora corregidas",
            type: "datetime",
            initial: "2026-12-10T09:55",
          },
        ],
      },
    ],
  },
  {
    id: "c1",
    kind: "cobro",
    title: "Mesa 04 · Cuenta #0138",
    when: "Hoy · 10:51",
    blocks: false,
    question: "¿Se cobró una vez o dos?",
    why: "La cuenta ya tenía un cobro cuando Camila Gómez envió otro. No se genera un reembolso solo.",
    facts: [
      ["Ya registrado", `${money(48500)} · Andrés Ruiz`],
      ["Segundo cobro", `Recibido ${money(50000)} · Camila Gómez`],
    ],
    choices: [
      {
        id: "retry",
        label: "Fue un reintento: no sumar efectivo",
        effect: "Se confirmó como duplicado; no entra efectivo.",
      },
      {
        id: "twice",
        label: "Se cobró dos veces",
        effect: "El segundo cobro entra a la caja como entrada de $ 48.500.",
        needs: "collect",
      },
    ],
  },
  {
    id: "u1",
    kind: "vigencia",
    title: "Terraza · Cuenta #0124",
    when: "9 dic · 18:20",
    blocks: false,
    question: "¿Se acepta este cobro?",
    why: "Luisa Mejía trabajaba sin conexión y no supo que su acceso se revocó a las 18:00. Cobró a las 18:20 y lo envió al reconectarse.",
    facts: [
      ["Operación", `Cobro · recibido ${money(22000)}`],
      ["Persona", "Luisa Mejía"],
      ["Llegó al servidor", "Hoy · 7:40"],
    ],
    choices: [
      {
        id: "accept",
        label: "Aceptar y sincronizar",
        effect: "El cobro se sincroniza tal como se hizo.",
        needs: "collect",
      },
      {
        id: "fix",
        label: "Corregir y sincronizar",
        effect:
          "El cobro se sincroniza con el efectivo corregido; el original queda en el historial.",
        needs: "collect",
        fields: [{ key: "received", label: "Efectivo recibido", type: "money", initial: "22000" }],
      },
      {
        id: "reject",
        label: "Rechazar",
        effect: "No se sincroniza. El registro y el motivo se conservan.",
      },
    ],
  },
  {
    id: "u2",
    kind: "vigencia",
    title: "Terraza · Cuenta #0124",
    when: "9 dic · 18:12",
    blocks: false,
    question: "¿Se acepta este producto en la cuenta?",
    why: "Luisa Mejía trabajaba sin conexión y no supo que su acceso se revocó a las 18:00. Lo agregó a las 18:12 y lo envió al reconectarse.",
    facts: [
      ["Operación", `Producto agregado · 2 × Latte · ${money(20000)}`],
      ["Persona", "Luisa Mejía"],
      ["Llegó al servidor", "Hoy · 7:40"],
    ],
    choices: [
      {
        id: "accept",
        label: "Aceptar y sincronizar",
        effect: "El producto se suma a la cuenta.",
        needs: "orders",
      },
      {
        id: "fix",
        label: "Corregir y sincronizar",
        effect: "El producto se suma con la cantidad corregida; el original queda en el historial.",
        needs: "orders",
        fields: [
          { key: "quantity", label: "Cantidad", type: "number", initial: "2" },
          { key: "amount", label: "Importe", type: "money", initial: "20000" },
        ],
      },
      {
        id: "reject",
        label: "Rechazar",
        effect: "No se sincroniza. El registro y el motivo se conservan.",
      },
    ],
  },
  {
    id: "h2",
    kind: "hora",
    title: "Retiro de caja · Compra de hielo",
    when: "9 dic · 21:40",
    blocks: false,
    question: "¿A qué jornada pertenece este retiro?",
    why: "Llegó después de cerrar la jornada del 9 de diciembre.",
    facts: [
      ["Retiro", `${money(8000)} · Camila Gómez · Caja 1`],
      ["Hora registrada", "9 dic · 21:40"],
      ["Llegó al servidor", "Hoy · 7:55"],
    ],
    choices: [
      { id: "keep", label: "Dejar 21:40 del 9 dic", effect: "Se confirma la hora registrada." },
      {
        id: "fix",
        label: "Corregir la hora",
        effect: "El retiro queda con la hora corregida; la original sigue en el historial.",
        fields: [
          {
            key: "time",
            label: "Fecha y hora corregidas",
            type: "datetime",
            initial: "2026-12-10T07:30",
          },
        ],
      },
    ],
  },
  {
    id: "k1",
    kind: "cierre",
    title: "Caja del 9 dic · turno de la noche",
    when: "9 dic · 21:05",
    blocks: false,
    question: "¿Se pueden recuperar las operaciones de Luisa Mejía?",
    why: "La caja se cerró sin las operaciones que Luisa Mejía no alcanzó a sincronizar y no figura completa.",
    facts: [
      ["Sin sincronizar", "Luisa Mejía"],
      ["Diferencia al cerrar", `− ${money(22000)}`],
      ["Motivo del cierre", "Luisa perdió el equipo al final del turno."],
    ],
    choices: [
      {
        id: "lost",
        label: "No: declararlas irrecuperables",
        effect: "El cierre queda resuelto con motivo e historial. No se reconstruyen operaciones.",
      },
    ],
  },
];

const seedDone: Done[] = [
  {
    id: "d1",
    kind: "hora",
    title: "Venta directa #0119",
    choice: "Dejar 16:02, la hora registrada",
    reason: "Estuvo sin conexión; la venta sí fue a esa hora.",
    by: "Camila Gómez",
    at: "Ayer · 16:20",
  },
  {
    id: "d2",
    kind: "cobro",
    title: "Mesa 6 · Cuenta #0112",
    choice: "Fue un reintento: no sumar efectivo",
    reason: "Se envió dos veces al volver la red.",
    by: "Andrés Ruiz",
    at: "Ayer · 13:05",
  },
];

// Priority: what holds the close, then money not yet confirmed, then the rest. Seed is already in order.
export const groupOf = (c: Case) =>
  c.blocks
    ? "Bloquean el cierre"
    : c.kind === "cobro" || c.kind === "vigencia"
      ? "Dinero por confirmar"
      : "Horas y cierres anteriores";

// With 2+ cajas each case belongs to one, and only its own caja's close waits for it. With one caja
// the name never shows. ponytail: fixed demo split; real cajas come from Configuración.
export const here = "Caja 1";
const cajaOf: Record<string, string> = {
  r1: "Caja 1",
  c1: "Caja 1",
  h2: "Caja 1",
  h1: "Caja 2",
  u1: "Caja 2",
  u2: "Caja 2",
  k1: "Caja 2",
};

export function useRevision(role: Role, online: boolean, cajas: number) {
  const perms = permsOf[role];
  const has = (p: Perm) => perms.includes(p);
  const multi = cajas > 1;
  const [cases, setCases] = useState(() =>
    role === "empty" ? [] : seed.map((c) => ({ ...c, caja: multi ? cajaOf[c.id] : undefined })),
  );
  const [done, setDone] = useState<Done[]>(seedDone);
  const [toast, setToast] = useState({ n: 0, text: "" });

  const canSee = has("review") || has("open");
  const visible = cases.filter((c) => has("review") || (c.kind === "cierre" && has("open")));
  // What holds this session's caja: every blocking case with one caja, only its own with several.
  const held = cases.filter((c) => c.blocks && (!c.caja || c.caja === here));
  // Who can't decide at all, and which choices still need the operation's own permission.
  const lockedBy = (): Perm | null => (has("review") ? null : "review");
  const choiceLockedBy = (choice: Choice): Perm | null =>
    lockedBy() ?? (choice.needs && !has(choice.needs) ? choice.needs : null);

  function resolve(c: Case, choice: Choice, reason: string) {
    if (!online || choiceLockedBy(choice) || !reason.trim()) return false;
    setCases((all) => all.filter(({ id }) => id !== c.id));
    setDone((all) => [
      {
        id: c.id,
        kind: c.kind,
        title: c.title,
        choice: choice.label,
        reason: reason.trim(),
        by: "Camila Gómez",
        at: "Hoy · 11:08",
      },
      ...all,
    ]);
    setToast(({ n }) => ({ n: n + 1, text: choice.effect }));
    // ponytail: last toast wins; an older timer only clears its own text.
    setTimeout(() => setToast((t) => (t.text === choice.effect ? { ...t, text: "" } : t)), 3500);
    return true;
  }

  return {
    online,
    multi,
    canSee,
    canReview: has("review"),
    visible,
    held,
    blocking: held.length,
    done: has("review") ? done : [],
    lockedBy,
    choiceLockedBy,
    resolve,
    toast,
  };
}
export type Revision = ReturnType<typeof useRevision>;
