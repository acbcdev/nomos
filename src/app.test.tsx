import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { availableBusinessLinks } from "./business/business-navigation-links";
import { type HomeData, readHome } from "./home/read-home";
import App from "./app";

vi.mock("./home/read-home", async (load) => ({
  ...(await load<typeof import("./home/read-home")>()),
  homeDeviceId: () => "celular-prueba",
  readHome: vi.fn(),
}));

const empty: HomeData = {
  business: null,
  firstUse: null,
  orders: null,
  directSales: null,
  payment: { methods: [], nequi: "", breb: "" },
  permissions: null,
  links: [],
  hasSession: false,
  operatorReady: false,
  operator: null,
  device: null,
  failed: false,
  cashStatus: "unknown",
  openedAt: undefined,
  cashSummary: null,
  pendingCashMovements: [],
  accountsAllowed: false,
  cached: false,
  accounts: null,
  readAccount: null,
  resolveReview: null,
  recordCashMovement: null,
  closeCash: null,
  collectDirectSale: null,
  products: [],
  cachedItems: undefined,
  tables: null,
  stock: null,
  expenses: null,
  notes: null,
  recipes: null,
  reviewCases: [],
  reviewCount: 0,
  pending: { pedidos: 0, gastos: 0, inventario: 0 },
};
const business = {
  id: "cafeteria",
  name: "Café Laurel",
  locale: "es-CO",
  currency: "COP",
  time_zone: "America/Bogota",
  enabled_modules: ["pedidos", "mesas", "inventario", "gastos", "notas"],
};
const permissions = { "orders.write": true, "cash.open": true, "tables.write": true };
const workspace = {
  ...empty,
  business,
  permissions,
  hasSession: true,
  operatorReady: true,
  device: "Barra",
  links: availableBusinessLinks(business.enabled_modules, permissions),
};

beforeEach(() => {
  vi.mocked(readHome).mockReset();
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
});

test("Inicio ofrece acceso y creación del negocio sin mostrar módulos de muestra", async () => {
  vi.mocked(readHome).mockResolvedValue(empty);
  render(<App />);
  expect(await screen.findByRole("heading", { name: "Conecta tu negocio" })).toBeVisible();
  expect(screen.getByRole("link", { name: "Iniciar sesión o crear un negocio" })).toHaveAttribute(
    "href",
    "/configuracion",
  );
  expect(screen.queryByRole("region", { name: "Cuenta del turno" })).not.toBeInTheDocument();
});

test("selecciona una cuenta por nombre y limita los paneles a módulos autorizados", async () => {
  vi.mocked(readHome).mockResolvedValue({
    ...workspace,
    cashStatus: "open",
    accountsAllowed: true,
    cached: true,
    accounts: ["Mesa 02", "Mostrador"].map((name) => ({
      id: name,
      name,
      service_mode: "counter",
      cash_entry_mode_at_open: "exact",
      created_at: "2026-12-10T14:24:00Z",
    })),
    cachedItems: {
      Mostrador: [
        {
          id: "frio",
          line_total_minor_units: "12800",
          product_name: "Café frío",
          quantity: 2,
          sale_mode: "quantity",
          service_status: "pending",
        },
      ],
    },
  });
  render(<App />);
  const sales = await screen.findByRole("region", { name: "Cuenta del turno" });
  const account = within(sales).getByRole("button", { name: "Mostrador" });
  fireEvent.click(account);
  expect(account).toHaveAttribute("aria-pressed", "true");
  expect(within(sales).getByText("2 × Café frío")).toBeVisible();
  expect(within(sales).getByRole("link", { name: "Ir a Ventas" })).toHaveAttribute(
    "href",
    "/ventas",
  );
  expect(screen.getByRole("link", { name: "Ir a Mesas" })).toHaveAttribute("href", "/ventas#mesas");
  expect(screen.queryByRole("heading", { name: "Inventario" })).not.toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "Notas y recetas" })).not.toBeInTheDocument();
});

test("tras un error permite reintentar y prioriza abrir la caja confirmada como cerrada", async () => {
  vi.mocked(readHome)
    .mockRejectedValueOnce(new Error("Sin respuesta"))
    .mockResolvedValueOnce({ ...workspace, cashStatus: "closed" });
  render(<App />);
  expect(await screen.findByRole("heading", { name: "No pudimos cargar el inicio" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
  expect(await screen.findByRole("link", { name: "Abrir caja en Ventas" })).toHaveAttribute(
    "href",
    "/ventas",
  );
});

test("muestra el resumen de caja en Inicio cuando no hay cuenta activa o al pulsar Ver caja", async () => {
  vi.mocked(readHome).mockResolvedValue({
    ...workspace,
    cashStatus: "open",
    openedAt: "2026-12-10T13:02:00Z",
    accountsAllowed: true,
    accounts: [
      {
        id: "acc-1",
        name: "Mesa 01",
        service_mode: "counter",
        cash_entry_mode_at_open: "exact",
        created_at: "2026-12-10T14:24:00Z",
      },
    ],
    cashSummary: {
      register: {
        id: "reg-1",
        business_id: "cafeteria",
        opening_amount_minor_units: "100000",
        opened_at: "2026-12-10T13:02:00Z",
        participating_device_ids: ["celular-prueba"],
        closed_at: null,
        expected_amount_minor_units: null,
        counted_amount_minor_units: null,
        difference_minor_units: null,
        review_status: "none",
        unresolved_device_ids: [],
        closure_review_reason: null,
        status: "open",
      },
      expected_amount_minor_units: "180000",
      time_review_pending: false,
      refund_review_pending: false,
      participants: [
        { device_id: "celular-prueba", name: "Barra", finished_at: null, status: "active" },
      ],
      movements: [
        {
          direction: "in",
          amount_minor_units: "20000",
          reason: "Sencillo",
          created_at: "2026-12-10T14:00:00Z",
          recorded_at: "2026-12-10T14:00:00Z",
          created_by: "u1",
          device_id: "Barra",
          actor: "Camila",
          permission: "cash.collect",
        },
      ],
    },
  });
  render(<App />);
  const sales = await screen.findByRole("region", { name: "Cuenta del turno" });
  fireEvent.click(within(sales).getByRole("button", { name: "Ver caja" }));
  expect(within(sales).getByText("Efectivo esperado")).toBeVisible();
  expect(within(sales).getByText(/\$\s*180\.000/)).toBeVisible();
  expect(within(sales).getByText(/Entrada · Sencillo/)).toBeVisible();
  fireEvent.click(within(sales).getByRole("button", { name: "Mesa 01" }));
  expect(within(sales).getByRole("heading", { name: "Mesa 01" })).toBeVisible();
});

test("Por atender abre los casos de revisión en contexto en la columna derecha de Inicio", async () => {
  vi.mocked(readHome).mockResolvedValue({
    ...workspace,
    permissions: { ...permissions, "operations.review": true },
    cashStatus: "open",
    reviewCount: 1,
    reviewCases: [
      {
        id: "time:cash_movement:op-1",
        kind: "time",
        blocks: true,
        title: "Movimiento de caja · andres@cafelaurel.co",
        when: "10:15 a. m.",
        question: "¿Qué hora vale para esta operación?",
        why: "La hora declarada difiere más de cinco minutos.",
        facts: [["Jornada", "2026-12-10"]],
        choices: [
          {
            id: "accepted",
            label: "Confirmar hora recibida",
            effect: "Conserva la hora del servidor.",
          },
        ],
        payload: {
          kind: "time",
          review: {
            source: "cash_movement",
            operation_id: "op-1",
            recorded_at: "2026-12-10T14:00:00Z",
            received_at: "2026-12-10T15:15:00Z",
            operational_day: "2026-12-10",
            device_id: "dev-1",
            actor: "andres@cafelaurel.co",
          },
        },
      },
    ],
  });

  render(<App />);
  const attention = await screen.findByRole("region", { name: /Por atender/ });
  fireEvent.click(within(attention).getByRole("button", { name: /Hora dudosa/ }));
  const sheet = screen.getByRole("region", { name: "Caso por revisar" });
  expect(within(sheet).getByText("¿Qué hora vale para esta operación?")).toBeVisible();
  fireEvent.click(within(sheet).getByRole("button", { name: "Cerrar" }));
  expect(screen.queryByRole("region", { name: "Caso por revisar" })).not.toBeInTheDocument();
});
