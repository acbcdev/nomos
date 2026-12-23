import { useState } from "react";
import type { Salon } from "../inicio/salon";

// Turno de caja: apertura con fondo, movimientos de efectivo, cierre con efectivo contado.
// Rules kept from the first caja round: offline movements stay pending and don't count until synced,
// close needs network + nothing pending, a lost phone forces a reason and leaves the close incomplete,
// and permissions split as in production: «Abrir y preparar caja» (cash.open) opens/closes,
// «Cobrar en efectivo» (cash.collect) registers movements; with neither, Caja isn't shown. New: only Efectivo counts, taken from the same `salon.paid`
// that drives «Cobrado: …» on Inicio.
export const scenarios = [
  ["active", "Turno en curso"],
  ["empty", "Caja por abrir"],
  ["lost", "Dispositivo perdido"],
] as const;
export type Scenario = (typeof scenarios)[number][0];

export const roles = [
  ["all", "Abrir caja y cobrar"],
  ["collect", "Solo cobrar en efectivo"],
  ["open", "Solo abrir y preparar caja"],
  ["none", "Sin permisos de caja"],
] as const;
export type Role = (typeof roles)[number][0];
export const permissionName = {
  open: "Abrir y preparar caja",
  collect: "Cobrar en efectivo",
};

export type Direction = "in" | "out";
export type Movement = {
  id: number;
  direction: Direction;
  amount: number;
  reason: string;
  actor: string;
  device: string;
  time: string;
  pending?: boolean;
};
type Device = { name: string; status: "active" | "finished" | "lost" };
type Register = {
  openedAt: string;
  opening: number;
  devices: Device[];
  movements: Movement[];
};
export type Closed = {
  counted: number;
  expected: number;
  reason: string;
  incomplete: boolean;
};

// The people working this caja, named by person; `here` is the active session.
export const here = "Camila Gómez";
export const deviceOptions = [here, "Mateo Ruiz"];
const actor = "Camila Gómez";

function seed(scenario: Scenario): Register | null {
  if (scenario === "empty") return null;
  return {
    openedAt: "8:02",
    opening: 180000,
    devices: [
      { name: here, status: "active" },
      { name: "Mateo Ruiz", status: scenario === "lost" ? "lost" : "finished" },
    ],
    movements: [
      {
        id: 3,
        direction: "out",
        amount: 48000,
        reason: "Pago a Panadería Norte",
        actor: "Mateo Ruiz",
        device: "Mateo Ruiz",
        time: "10:15",
      },
      {
        id: 2,
        direction: "out",
        amount: 24000,
        reason: "Compra de hielo",
        actor,
        device: here,
        time: "9:40",
      },
      {
        id: 1,
        direction: "in",
        amount: 30000,
        reason: "Cambio para el turno",
        actor,
        device: here,
        time: "9:10",
      },
    ],
  };
}

export function useCaja(
  salon: Pick<Salon, "paid">,
  scenario: Scenario,
  online: boolean,
  role: Role,
  // ponytail: lets the revision prototype hold the close on pending reviews; unused elsewhere.
  extra: string[] = [],
) {
  const [register, setRegister] = useState(() => seed(scenario));
  const [closed, setClosed] = useState<Closed | null>(null);
  const [notice, setNotice] = useState("");
  const canOpen = role === "all" || role === "open";
  const canMove = role === "all" || role === "collect";
  const canSee = role !== "none";

  const movements = register?.movements ?? [];
  const devices = register?.devices ?? [];
  const pending = movements.filter((m) => m.pending).length;
  const hasLost = devices.some((d) => d.status === "lost");
  const cashSales = salon.paid
    .filter(({ method }) => method === "Efectivo")
    .reduce((sum, p) => sum + p.total, 0);
  const net = (direction: Direction) =>
    movements
      .filter((m) => m.direction === direction && !m.pending)
      .reduce((sum, m) => sum + m.amount, 0);
  const moved = { in: net("in"), out: net("out") };
  const expected = (register?.opening ?? 0) + cashSales + moved.in - moved.out;
  const partial = !online || pending > 0 || hasLost;
  const blockers = [
    !online && "Sin conexión: el cierre necesita la red.",
    pending > 0 && `${pending} ${pending === 1 ? "movimiento" : "movimientos"} sin sincronizar.`,
    ...extra,
  ].filter((b): b is string => !!b);
  const canClose = canOpen && !!register && blockers.length === 0;

  function open(opening: number, participants: string[]) {
    if (!canOpen || !online || register || !participants.includes(here)) return false;
    setRegister({
      openedAt: "11:05",
      opening,
      devices: participants.map((name) => ({ name, status: "active" })),
      movements: [],
    });
    setClosed(null);
    setNotice("Caja abierta.");
    return true;
  }
  function move(direction: Direction, amount: number, reason: string) {
    if (!register || !canMove || amount <= 0 || !reason.trim()) return false;
    const time = `11:${String(5 + movements.filter((m) => m.id > 3).length).padStart(2, "0")}`;
    setRegister({
      ...register,
      movements: [
        {
          id: movements.length + 1,
          direction,
          amount,
          reason: reason.trim(),
          actor,
          device: here,
          time,
          pending: !online,
        },
        ...movements,
      ],
    });
    setNotice(
      online
        ? direction === "in"
          ? "Entrada registrada."
          : "Retiro registrado."
        : "Guardado sin conexión. Sincroniza al volver la red; hasta entonces no suma al total.",
    );
    return true;
  }
  function sync() {
    if (!register || !online || !pending) return;
    setRegister({
      ...register,
      movements: movements.map((m) => ({ ...m, pending: false })),
    });
    setNotice("Movimientos sincronizados. El efectivo esperado está al día.");
  }
  function close(counted: number, reason: string) {
    if (!canClose || (hasLost && !reason.trim())) return false;
    setClosed({
      counted,
      expected,
      reason: reason.trim(),
      incomplete: hasLost,
    });
    setRegister(null);
    setNotice(hasLost ? "Caja cerrada con revisión pendiente." : "Caja cerrada.");
    return true;
  }

  return {
    register,
    closed,
    clearClosed: () => setClosed(null),
    notice,
    clearNotice: () => setNotice(""),
    online,
    canOpen,
    canMove,
    canSee,
    movements,
    devices,
    pending,
    hasLost,
    cashSales,
    moved,
    expected,
    partial,
    blockers,
    canClose,
    open,
    move,
    sync,
    close,
  };
}
export type Caja = ReturnType<typeof useCaja>;
