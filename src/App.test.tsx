import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { availableBusinessLinks } from "./business/business-navigation-links";
import { type HomeData, readHome } from "./home/home-data";
import App from "./App";

vi.mock("./home/home-data", async (load) => ({
  ...(await load<typeof import("./home/home-data")>()),
  homeDeviceId: () => "celular-prueba",
  readHome: vi.fn(),
}));

const empty: HomeData = {
  business: null,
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
  accountsAllowed: false,
  cached: false,
  accounts: null,
  readAccount: null,
  cachedItems: undefined,
  tables: null,
  stock: null,
  expenses: null,
  notes: null,
  recipes: null,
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
