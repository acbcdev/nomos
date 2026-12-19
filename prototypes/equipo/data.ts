import { useState } from "react";
import { permissions, type Permission } from "@/business/business-types";

// Demo Equipo for Café Laurel. Rules kept from production (BusinessTeam.tsx, migrations) and the direction in
// UI-REDESIGN.md §8 (2026-12-14, NOT final):
// - Real permission ids/labels from business-types.ts. Managing the team = «Gestionar equipo» (team.manage).
// - At least one person must keep team.manage (production only guards the signed-in person; here: anyone).
// - Direction: invite by email OR phone with permissions in one step; the invite stays «pendiente» until the
//   person enters for the first time (code, no password) and that phone is registered then.
// - Changes need connection (RPCs); the page reads what was loaded.
export type Role = "admin" | "unico" | "sin" | "catalogo";
export const roles: readonly [Role, string][] = [
  ["admin", "Administra todo"],
  ["unico", "Única persona que gestiona el equipo"],
  ["sin", "Sin «Gestionar equipo»"],
  ["catalogo", "Solo «Gestionar catálogo»"],
];

export type Perms = Partial<Record<Permission, boolean>>;
export type Person = {
  id: string;
  name: string | null; // null while pending: only the contact is known
  contact: string;
  kind: "email" | "phone";
  me?: boolean;
  pending?: string; // «enviada hace 2 h»
  perms: Perms;
};
export type Device = {
  id: string;
  name: string;
  holders: string[];
  shared: boolean;
  status: "ok" | "soon" | "expired" | "lost";
  note: string;
};

export const label = Object.fromEntries(permissions) as Record<Permission, string>;
export const effect: Record<Permission, string> = {
  "business.configure": "Cambia nombre, módulos, moneda y reglas de cobro.",
  "team.manage": "Invita personas y cambia sus permisos.",
  "catalog.manage": "Crea y edita productos y precios.",
  "devices.authorize": "Registra y renueva celulares.",
  "devices.revoke": "Revoca celulares o los declara perdidos.",
  "operations.review": "Resuelve cobros, horas y cierres por revisar.",
  "cash.open": "Abre y cierra la caja del turno.",
  "cash.collect": "Cobra en efectivo y registra movimientos de caja.",
  "orders.write": "Abre cuentas, toma pedidos y los entrega.",
  "tables.write": "Atiende cuentas de mesa y las traslada.",
  "inventory.write": "Registra entradas y conteos de existencias.",
  "inventory.adjust": "Registra mermas, sobrantes y devoluciones físicas.",
  "expenses.write": "Registra gastos y sus comprobantes.",
  "notes.write": "Lee y escribe apuntes y recetas.",
  "costs.read": "Ve precios de compra y costos estimados.",
};
export const groups: readonly [string, readonly Permission[]][] = [
  [
    "Administración",
    [
      "business.configure",
      "team.manage",
      "catalog.manage",
      "devices.authorize",
      "devices.revoke",
      "operations.review",
    ],
  ],
  ["Caja", ["cash.open", "cash.collect"]],
  ["Servicio", ["orders.write", "tables.write"]],
  [
    "Gestión",
    ["inventory.write", "inventory.adjust", "expenses.write", "notes.write", "costs.read"],
  ],
];
const asPerms = (ids: Permission[]): Perms => Object.fromEntries(ids.map((id) => [id, true]));
// A preset is a template: applying it COPIES its permissions. Editing it later does not change people who got it
// (production has no roles; permissions are per person).
export type Preset = { id: string; name: string; perms: Perms; builtin?: boolean };
const builtinPresets: Preset[] = [
  {
    id: "servicio",
    name: "Servicio",
    builtin: true,
    perms: asPerms(["orders.write", "tables.write", "cash.collect"]),
  },
  {
    id: "caja",
    name: "Caja",
    builtin: true,
    perms: asPerms([
      "cash.open",
      "cash.collect",
      "orders.write",
      "tables.write",
      "operations.review",
    ]),
  },
  {
    id: "inv",
    name: "Inventario y gastos",
    builtin: true,
    perms: asPerms(["inventory.write", "expenses.write", "notes.write"]),
  },
  {
    id: "admin",
    name: "Administración",
    builtin: true,
    perms: asPerms(permissions.map(([id]) => id)),
  },
];
const presetByName = (name: string) => builtinPresets.find((p) => p.name === name)!.perms;
export const count = (p: Perms) => Object.values(p).filter(Boolean).length;

export function parseContact(raw: string): { kind: "email" | "phone"; value: string } | null {
  const text = raw.trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) return { kind: "email", value: text.toLowerCase() };
  let digits = text.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("57")) digits = digits.slice(2);
  if (/^3\d{9}$/.test(digits))
    return {
      kind: "phone",
      value: `+57 ${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`,
    };
  return null;
}

export const initials = (p: Person) =>
  !p.name
    ? "··"
    : p.name
        .split(/[\s@.]+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0].toUpperCase())
        .join("");

const seed = (role: Role): Person[] => [
  {
    id: "camila",
    name: "Camila Gómez",
    contact: "camila@cafelaurel.co",
    kind: "email",
    me: true,
    perms: presetByName("Administración"),
  },
  {
    id: "andres",
    name: "Andrés Rojas",
    contact: "andres.rojas@gmail.com",
    kind: "email",
    perms: asPerms(
      role === "unico"
        ? ["catalog.manage", "operations.review", "inventory.write", "expenses.write", "costs.read"]
        : [
            "team.manage",
            "catalog.manage",
            "operations.review",
            "inventory.write",
            "expenses.write",
            "costs.read",
          ],
    ),
  },
  {
    id: "laura",
    name: "Laura Peña",
    contact: "+57 311 456 7890",
    kind: "phone",
    perms: presetByName("Caja"),
  },
  {
    id: "mateo",
    name: "Mateo Silva",
    contact: "mateo.silva@outlook.com",
    kind: "email",
    perms: presetByName("Servicio"),
  },
  {
    id: "pend",
    name: null,
    contact: "+57 320 998 1122",
    kind: "phone",
    pending: "Enviada hace 2 h",
    perms: asPerms(["orders.write", "tables.write"]),
  },
];
const devices = (): Device[] => [
  {
    id: "caja1",
    name: "Caja 1",
    holders: ["laura", "mateo"],
    shared: true,
    status: "ok",
    note: "Autorizado · vence en 4 días",
  },
  {
    id: "cam",
    name: "Celular de Camila",
    holders: ["camila"],
    shared: false,
    status: "ok",
    note: "Autorizado · vence en 11 días",
  },
  {
    id: "and",
    name: "Celular de Andrés",
    holders: ["andres"],
    shared: false,
    status: "expired",
    note: "Autorización vencida · necesita conexión para renovarse",
  },
];

export type Equipo = ReturnType<typeof useEquipo>;
let ids = 0;
export function useEquipo(role: Role, online: boolean) {
  const [people, setPeople] = useState(() => seed(role));
  const [devs, setDevs] = useState(devices);
  const [notice, setNotice] = useState("");
  const [presets, setPresets] = useState<Preset[]>([
    ...builtinPresets,
    {
      id: "p-barra",
      name: "Barista",
      perms: asPerms(["orders.write", "tables.write", "cash.collect", "inventory.write"]),
    },
  ]);
  const managers = people.filter((p) => p.perms["team.manage"]).length;

  const lockReason = (p: Person, perm?: Permission) =>
    !online
      ? "Guardar cambios necesita conexión."
      : perm === "team.manage" && p.perms[perm] && managers === 1
        ? "Debe quedar al menos una persona que gestione el equipo."
        : undefined;
  const update = (id: string, fn: (p: Person) => Person) =>
    setPeople((list) => list.map((p) => (p.id === id ? fn(p) : p)));

  return {
    people,
    presets,
    // returns the error to show, or null when saved. id null = new preset.
    savePreset(id: string | null, name: string, perms: Perms): string | null {
      const n = name.trim();
      if (!online) return "Guardar necesita conexión.";
      if (!n) return "Escribe un nombre.";
      if (presets.some((p) => p.id !== id && p.name.toLowerCase() === n.toLowerCase()))
        return "Ya existe una plantilla con ese nombre.";
      if (id)
        setPresets((l) => l.map((p) => (p.id === id && !p.builtin ? { ...p, name: n, perms } : p)));
      else setPresets((l) => [...l, { id: `p${++ids}`, name: n, perms }]);
      setNotice(id ? `Plantilla «${n}» guardada.` : `Plantilla «${n}» creada.`);
      return null;
    },
    deletePreset(id: string) {
      const p = presets.find((x) => x.id === id);
      if (!p || p.builtin || !online) return;
      setPresets((l) => l.filter((x) => x.id !== id));
      setNotice(`Plantilla «${p.name}» eliminada. Las personas conservan sus permisos.`);
    },
    devices: devs,
    online,
    notice,
    clearNotice: () => setNotice(""),
    lockReason,
    setPerm(id: string, perm: Permission, on: boolean) {
      const p = people.find((x) => x.id === id);
      if (!p || lockReason(p, perm)) return;
      update(id, (x) => ({ ...x, perms: { ...x.perms, [perm]: on } }));
    },
    setPerms(id: string, perms: Perms) {
      const p = people.find((x) => x.id === id);
      if (
        !p ||
        lockReason(p) ||
        (p.perms["team.manage"] && managers === 1 && !perms["team.manage"])
      )
        return;
      update(id, (x) => ({ ...x, perms }));
    },
    // returns the error to show in the form, or null when sent
    invite(raw: string, perms: Perms): string | null {
      if (!online) return "Invitar necesita conexión.";
      const c = parseContact(raw);
      if (!c) return "Escribe un correo o un celular de 10 dígitos (3xx xxx xxxx).";
      if (people.some((p) => p.contact === c.value)) return "Esa persona ya está en el equipo.";
      const id = `n${++ids}`;
      setPeople((list) => [
        ...list,
        { id, name: null, contact: c.value, kind: c.kind, pending: "Enviada ahora", perms },
      ]);
      setNotice(`Invitación enviada a ${c.value}. Entra con un código; no necesita contraseña.`);
      return null;
    },
    resend(id: string) {
      if (!online) return setNotice("Reenviar necesita conexión.");
      update(id, (p) => ({ ...p, pending: "Enviada ahora" }));
      setNotice("Invitación reenviada.");
    },
    remove(id: string) {
      const p = people.find((x) => x.id === id);
      if (!p || lockReason(p, "team.manage")) return;
      setPeople((list) => list.filter((x) => x.id !== id));
      setNotice(p.pending ? "Invitación cancelada." : `${p.name} ya no tiene acceso.`);
    },
    deviceAction(id: string, what: "renew" | "lost") {
      if (!online) return setNotice("Esta acción necesita conexión.");
      const d = devs.find((x) => x.id === id);
      if (!d) return;
      setDevs((list) =>
        list.map((x) =>
          x.id !== id
            ? x
            : what === "renew"
              ? { ...x, status: "ok", note: "Autorizado · vence en 14 días" }
              : { ...x, status: "lost", note: "Declarado perdido · ya no puede operar" },
        ),
      );
      setNotice(what === "renew" ? `${d.name} renovado.` : `${d.name} declarado perdido.`);
    },
  };
}

// Which Configuración sections a person sees. No permission, no link (UI-REDESIGN.md, «Permisos en la navegación»).
export type SectionId =
  | "general"
  | "cobros"
  | "catalogo"
  | "mesas"
  | "equipo"
  | "celulares"
  | "apariencia";
export const needs: Record<SectionId, Permission | null> = {
  general: "business.configure",
  cobros: "business.configure",
  catalogo: "catalog.manage",
  mesas: "business.configure",
  equipo: "team.manage",
  celulares: "devices.authorize",
  apariencia: null,
};
export const allowed = (role: Role, id: SectionId) =>
  needs[id] === null ||
  (role === "catalogo" ? id === "catalogo" : role === "sin" ? id !== "equipo" : true);
