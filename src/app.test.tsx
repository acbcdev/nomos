import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import type { PendingOperation } from "@/sync/outbox";
import type { BusinessCopy } from "@/sync/read-business";
import { copyWith } from "@/test/business-copy";
import App from "./app";

const { useBusiness, record } = vi.hoisted(() => ({ useBusiness: vi.fn(), record: vi.fn() }));
vi.mock("@/sync/use-business", () => ({ useBusiness }));
vi.mock("virtual:pwa-register/react", () => ({ useRegisterSW: () => ({}) }));

const sync = vi.fn();
const discard = vi.fn();
function holds(state: {
  copy?: BusinessCopy;
  pending?: PendingOperation[];
  error?: string;
  entered?: boolean;
}) {
  useBusiness.mockReturnValue({
    copy: state.copy ?? null,
    pending: state.pending ?? [],
    member: state.copy || state.entered ? { userId: "u1", businessId: "biz" } : null,
    loading: false,
    isOnline: true,
    error: state.error ?? "",
    recordAll: record,
    applyNow: vi.fn(),
    sync,
    discard,
  });
}

const sold = { id: "old", operation_id: "o-cash", amount: 1, status: "valid", method: "efectivo" };
const account = { mode: "counter", status: "open", operation_id: "o-cash" };
const open = {
  payments: [sold],
  accounts: [
    { ...account, id: "a1", name: "Cuenta 1", table_id: "t1" },
    { ...account, id: "a2", name: "Mostrador", table_id: null },
  ],
  account_items: [
    {
      id: "i1",
      operation_id: "o-cash",
      account_id: "a2",
      name: "Café frío",
      price: 6400,
      sale_mode: "quantity",
      quantity: 2,
      amount: 12800,
      ready_quantity: 0,
      delivered_quantity: 0,
      cancelled_quantity: 0,
    },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
});

test("sin nadie en el celular, Inicio lleva a entrar", () => {
  holds({});
  render(<App />);
  expect(screen.getByRole("heading", { name: "Entra a tu negocio" })).toBeVisible();
  expect(screen.getByRole("link", { name: "Entrar" })).toHaveAttribute("href", "/entrar");
  expect(screen.queryByRole("region", { name: "Cuenta del turno" })).not.toBeInTheDocument();
});

test("si el negocio no se pudo leer, permite reintentar", () => {
  holds({ entered: true });
  render(<App />);
  expect(screen.getByRole("heading", { name: "No pudimos cargar el inicio" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
  expect(sync).toHaveBeenCalled();
});

test("muestra las cuentas abiertas y, al soltarlas, la caja", () => {
  holds({ copy: copyWith(open) });
  render(<App />);
  const shift = screen.getByRole("region", { name: "Cuenta del turno" });
  expect(within(shift).getByRole("button", { name: "Mesa 1 · Cuenta 1" })).toBeVisible();
  fireEvent.click(within(shift).getByRole("button", { name: "Mostrador" }));
  expect(within(shift).getByText("2 × Café frío")).toBeVisible();
  expect(screen.getByRole("button", { name: /Mesa 1, recién abierta/ })).toBeVisible();

  fireEvent.click(within(shift).getByRole("button", { name: "Ver caja" }));
  expect(within(shift).getByText("Efectivo esperado")).toBeVisible();
});

test("con la caja cerrada, lo primero es abrirla", () => {
  holds({ copy: copyWith({ payments: [sold], cash_registers: [] }) });
  render(<App />);
  expect(screen.getByRole("link", { name: "Abrir caja en Ventas" })).toBeVisible();
});

test("lo que el servidor rechazó dice por qué y se puede descartar", () => {
  const rejected = {
    id: "x",
    type: "cash.movement",
    data: {},
    recordedAt: "2027-01-01T13:00:00Z",
    error: "Permiso requerido",
  } as PendingOperation;
  holds({ copy: copyWith({ payments: [sold] }), pending: [rejected] });
  render(<App />);
  const attention = screen.getByRole("region", { name: "Por atender" });
  fireEvent.click(within(attention).getByText("Caja sin registrar"));
  expect(within(attention).getByText(/Permiso requerido/)).toBeVisible();
  fireEvent.click(within(attention).getByRole("button", { name: "Descartar" }));
  expect(discard).toHaveBeenCalledWith("x");
});

test("un segundo cobro se resuelve desde la columna derecha", async () => {
  record.mockResolvedValue(["r"]);
  const second = { ...sold, id: "p2", account_id: "a1", status: "review" };
  holds({
    copy: copyWith({ ...open, payments: [sold, second] }, {}, [
      "accounts.write",
      "tables.write",
      "payments.review",
    ]),
  });
  render(<App />);
  const attention = screen.getByRole("region", { name: "Por atender" });
  fireEvent.click(within(attention).getByRole("button", { name: /Cobro duplicado/ }));
  const sheet = screen.getByRole("region", { name: "Caso por revisar" });
  fireEvent.click(within(sheet).getByRole("radio", { name: /Fue un cobro repetido/ }));
  fireEvent.change(within(sheet).getByRole("textbox"), { target: { value: "Repetido" } });
  fireEvent.click(within(sheet).getByRole("button", { name: "Resolver" }));
  expect(await screen.findByText("Caso resuelto.")).toBeVisible();
  expect(record).toHaveBeenCalledWith([
    {
      type: "payment.review",
      data: { payment_id: "p2", outcome: "duplicate", reason: "Repetido" },
    },
  ]);
});
