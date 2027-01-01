import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { HomeFirstUse } from "./home-first-use";
import type { HomeBusiness, HomeProduct } from "./home-view";

const business: HomeBusiness = {
  id: "biz-1",
  name: "Café Laurel",
  locale: "es-CO",
  time_zone: "America/Bogota",
  enabled_modules: ["pedidos"],
  currency: "COP",
};
const latte: HomeProduct = {
  id: "p-1",
  name: "Latte",
  price_minor_units: "10500",
  sale_mode: "quantity",
};
const ok = { ok: true, message: "" };

beforeEach(() => localStorage.clear());

function renderStart(props: Partial<Parameters<typeof HomeFirstUse>[0]> = {}) {
  const actions = {
    saveProduct: vi.fn().mockResolvedValue(ok),
    openCash: vi.fn().mockResolvedValue(ok),
    createTables: vi.fn().mockResolvedValue(ok),
    collectDirectSale: vi.fn().mockResolvedValue(ok),
  };
  render(
    <HomeFirstUse
      actions={actions as never}
      business={business}
      products={[]}
      cashOpen={false}
      tableCount={null}
      online
      {...props}
    />,
  );
  return actions;
}

const step = (name: RegExp) =>
  within(screen.getByRole("list", { name: "Para empezar" })).getByRole("button", { name });

test("un negocio nuevo ve qué falta y agrega su primer producto", async () => {
  const actions = renderStart();

  expect(screen.getByText(/Para tu primera venta falta/)).toHaveTextContent(
    "lo que vendes y abrir la caja",
  );
  expect(screen.getByRole("button", { name: "Venta directa" })).toBeDisabled();

  fireEvent.change(screen.getByLabelText("Producto"), { target: { value: " Latte " } });
  fireEvent.change(screen.getByLabelText("Precio"), { target: { value: "10500" } });
  fireEvent.click(screen.getByRole("button", { name: "Agregar" }));

  await waitFor(() =>
    expect(actions.saveProduct).toHaveBeenCalledWith({
      name: "Latte",
      price_minor_units: "10500",
      sale_mode: "quantity",
    }),
  );
  await waitFor(() => expect(screen.getByLabelText("Producto")).toHaveValue(""));
});

test("no repite un producto que ya está en el catálogo", () => {
  const actions = renderStart({ products: [latte] });
  fireEvent.click(step(/Lo que vendes/));

  fireEvent.change(screen.getByLabelText("Producto"), { target: { value: "latte" } });
  fireEvent.change(screen.getByLabelText("Precio"), { target: { value: "9000" } });
  fireEvent.click(screen.getByRole("button", { name: "Agregar" }));

  expect(screen.getByRole("alert")).toHaveTextContent("Ya está en el catálogo.");
  expect(actions.saveProduct).not.toHaveBeenCalled();
});

test("abre la caja con el efectivo inicial y dice por qué no se pudo", async () => {
  const actions = renderStart();
  actions.openCash.mockResolvedValue({ ok: false, message: "Ya hay un turno de caja abierto" });
  fireEvent.click(step(/Caja/));

  fireEvent.click(screen.getByRole("button", { name: /50\.000/ }));
  fireEvent.click(screen.getByRole("button", { name: "Abrir caja" }));

  expect(await screen.findByRole("alert")).toHaveTextContent("Ya hay un turno de caja abierto");
  expect(actions.openCash).toHaveBeenCalledWith("50000");
});

test("crea las mesas que se piden", async () => {
  const actions = renderStart();
  fireEvent.click(step(/Mesas/));

  fireEvent.change(screen.getByLabelText("Cuántas mesas"), { target: { value: "2" } });
  fireEvent.click(screen.getByRole("button", { name: "Crear 2 mesas" }));

  await waitFor(() => expect(actions.createTables).toHaveBeenCalledWith(2));
});

test("recuerda que no se atiende en mesas", () => {
  renderStart();
  fireEvent.click(step(/Mesas/));
  fireEvent.click(screen.getByRole("button", { name: "No atiendo en mesas" }));

  expect(step(/Mesas/)).toHaveTextContent("Sin mesas");
});

test("sin conexión no guarda nada", () => {
  const actions = renderStart({ online: false });

  expect(screen.getByRole("button", { name: "Agregar" })).toBeDisabled();
  expect(screen.getByText("Guardar necesita conexión.")).toBeVisible();
  expect(actions.saveProduct).not.toHaveBeenCalled();
});

test("con catálogo y caja abierta se puede hacer la primera venta", () => {
  renderStart({
    products: [latte],
    cashOpen: true,
  });

  expect(screen.getByText(/Ya puedes hacer/)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Venta directa" }));
  expect(screen.getByRole("group", { name: "Productos disponibles" })).toBeVisible();
});
