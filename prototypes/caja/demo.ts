import { useState } from "react";
import { currencyScale, formatMinorUnits, parseMinorUnits } from "@/business/money";

export const scenarios = [
  ["active", "Turno en curso"],
  ["offline", "Sin conexión"],
  ["empty", "Caja por abrir"],
  ["lost", "Celular perdido"],
  ["read", "Solo consulta"],
] as const;

export type Scenario = (typeof scenarios)[number][0];
export type Direction = "in" | "out";
type Device = { name: string; status: "active" | "finished" | "lost" };
export type Movement = {
  id: number;
  direction: Direction;
  amount: bigint;
  reason: string;
  actor: string;
  device: string;
  time: string;
  pending?: boolean;
};
type Register = {
  openedAt: string;
  opening: bigint;
  netSales: bigint;
  devices: Device[];
  movements: Movement[];
  pendingSales: bigint;
};
type Receipt = { counted: bigint; expected: bigint; reason: string };

const scale = currencyScale("COP", "es-CO");
const cop = (pesos: number) => BigInt(pesos) * 10n ** BigInt(scale);
export const money = (minor: bigint) => formatMinorUnits(minor, "COP", "es-CO");
export const amountOf = (input: string) => parseMinorUnits(input, scale, ",");
export const currentDevice = "Mostrador";
export const deviceOptions = [currentDevice, "Salón"];
const timeNow = () =>
  new Intl.DateTimeFormat("es-CO", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "America/Bogota",
  }).format(new Date());

function initialRegister(scenario: Scenario): Register | null {
  if (scenario === "empty") return null;
  return {
    openedAt: "08:00",
    opening: cop(180000),
    netSales: cop(248500),
    pendingSales: scenario === "active" || scenario === "offline" ? cop(18500) : 0n,
    devices: [
      { name: currentDevice, status: "active" },
      { name: "Salón", status: scenario === "lost" ? "lost" : "finished" },
    ],
    movements: [
      {
        id: 3,
        direction: "in",
        amount: cop(30000),
        reason: "Cambio para mostrador",
        actor: "Camila Gómez",
        device: currentDevice,
        time: "12:10",
      },
      {
        id: 2,
        direction: "out",
        amount: cop(48000),
        reason: "Pago a Panadería Norte",
        actor: "Mateo Ruiz",
        device: "Salón",
        time: "11:42",
      },
      {
        id: 1,
        direction: "out",
        amount: cop(24000),
        reason: "Compra de hielo",
        actor: "Camila Gómez",
        device: currentDevice,
        time: "10:15",
      },
    ],
  };
}

export function useCashDemo(scenario: Scenario) {
  const [register, setRegister] = useState(() => initialRegister(scenario));
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [notice, setNotice] = useState("");
  const [online, setOnline] = useState(scenario !== "offline");
  const canManage = scenario !== "read";
  const movements = register?.movements ?? [];
  const devices = register?.devices ?? [];
  const pending =
    movements.filter((item) => item.pending).length + (register?.pendingSales ? 1 : 0);
  const expected =
    (register?.opening ?? 0n) +
    (register?.netSales ?? 0n) +
    movements.reduce(
      (total, item) =>
        total + (item.pending ? 0n : item.direction === "in" ? item.amount : -item.amount),
      0n,
    );
  const localActive = devices.some(
    (device) => device.name === currentDevice && device.status === "active",
  );
  const activeCount = devices.filter((device) => device.status === "active").length;
  const hasLost = devices.some((device) => device.status === "lost");
  const partial = !online || activeCount > 0 || pending > 0 || hasLost;
  const canMove = canManage && localActive;
  const canFinish = canMove && online && pending === 0;
  const canClose = canManage && !!register && online && pending === 0 && activeCount === 0;
  const status = !register ? "Caja cerrada" : "Caja abierta";
  const estimateLabel = hasLost
    ? "Faltan datos del celular perdido"
    : partial
      ? "Total parcial"
      : "Total conciliado";

  function open(opening: bigint, participants: string[]) {
    if (!canManage || !online || register || opening < 0n || !participants.includes(currentDevice))
      return false;
    setRegister({
      openedAt: timeNow(),
      opening,
      netSales: 0n,
      pendingSales: 0n,
      movements: [],
      devices: participants.map((name) => ({ name, status: "active" })),
    });
    setReceipt(null);
    setNotice("Caja abierta para los celulares seleccionados.");
    return true;
  }

  function move(direction: Direction, amount: bigint, reason: string) {
    if (!register || !canMove || amount <= 0n || !reason.trim()) return false;
    setRegister({
      ...register,
      movements: [
        {
          id: movements.length + 1,
          direction,
          amount,
          reason: reason.trim(),
          actor: "Camila Gómez",
          device: currentDevice,
          time: timeNow(),
          pending: !online,
        },
        ...movements,
      ],
    });
    setNotice(
      online
        ? "Movimiento de caja registrado."
        : "Movimiento guardado en este celular. Sincronízalo para actualizar el total.",
    );
    return true;
  }

  function sync() {
    if (!register || !online) return;
    setRegister({
      ...register,
      netSales: register.netSales + register.pendingSales,
      pendingSales: 0n,
      movements: movements.map((item) => ({ ...item, pending: false })),
    });
    setNotice(
      pending
        ? "Operaciones sincronizadas. El efectivo esperado está actualizado."
        : "No hay operaciones nuevas por sincronizar.",
    );
  }

  function finish(name: string) {
    if (!register || !online || pending || !canManage) return;
    setRegister({
      ...register,
      devices: devices.map((device) =>
        device.name === name && device.status === "active"
          ? { ...device, status: "finished" }
          : device,
      ),
    });
    setNotice(
      name === currentDevice
        ? "Este celular terminó el turno y ya no puede registrar movimientos."
        : `${name} terminó el turno desde su propio celular.`,
    );
  }

  function close(counted: bigint, reason: string) {
    if (!canClose || counted < 0n || (hasLost && !reason.trim())) return false;
    setReceipt({ counted, expected, reason: hasLost ? reason.trim() : "" });
    setRegister(null);
    setNotice(
      hasLost
        ? "Caja cerrada con revisión pendiente. El cierre no se considera completo."
        : "Caja cerrada. Las cuentas abiertas continúan en el siguiente turno.",
    );
    return true;
  }

  return {
    register,
    receipt,
    notice,
    online,
    setOnline,
    pending,
    movements,
    devices,
    expected,
    activeCount,
    canMove,
    canManage,
    canFinish,
    canClose,
    status,
    estimateLabel,
    partial,
    hasLost,
    open,
    move,
    sync,
    finish,
    close,
  };
}

export type CashDemo = ReturnType<typeof useCashDemo>;
