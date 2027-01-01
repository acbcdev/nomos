import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { HomeFirstUse } from "./home-first-use";
import type { HomeBusiness, HomeProduct } from "./read-home";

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
  active: true,
};
const settings = {
  ...business,
  accent: "cuaderno",
  operational_day_start: "04:00",
  offline_margin_hours: 12,
  offline_hard_limit_hours: 72,
  cash_entry_mode: "received",
  counter_payment_timing: "before_service",
  takeout_payment_timing: "before_service",
  refund_mode: "total_only",
  counter_service_tracking: false,
  takeout_service_tracking: true,
};

beforeEach(() => localStorage.clear());

function fakeClient() {
  const rpc = vi.fn().mockResolvedValue({ data: {}, error: null });
  const single = vi.fn().mockResolvedValue({ data: settings, error: null });
  const from = vi.fn(() => ({ select: () => ({ eq: () => ({ single }) }) }));
  return { rpc, from };
}

function renderStart(props: Partial<Parameters<typeof HomeFirstUse>[0]> = {}) {
  const client = fakeClient();
  const onRefresh = vi.fn();
  render(
    <HomeFirstUse
      client={client as never}
      business={business}
      products={[]}
      cashOpen={false}
      tableCount={null}
      actorId="user-1"
      deviceId="device-1"
      online
      onRefresh={onRefresh}
      {...props}
    />,
  );
  return { client, onRefresh };
}

const step = (name: RegExp) =>
  within(screen.getByRole("list", { name: "Para empezar" })).getByRole("button", { name });

test("un negocio nuevo ve qué falta y agrega su primer producto", async () => {
  const { client, onRefresh } = renderStart();

  expect(screen.getByText(/Para tu primera venta falta/)).toHaveTextContent(
    "lo que vendes y abrir la caja",
  );
  expect(screen.getByRole("button", { name: "Venta directa" })).toBeDisabled();

  fireEvent.change(screen.getByLabelText("Producto"), { target: { value: " Latte " } });
  fireEvent.change(screen.getByLabelText("Precio"), { target: { value: "10500" } });
  fireEvent.click(screen.getByRole("button", { name: "Agregar" }));

  await waitFor(() => expect(onRefresh).toHaveBeenCalled());
  expect(client.rpc).toHaveBeenCalledWith("save_business_product", {
    p_business_id: "biz-1",
    p_product_id: null,
    p_name: "Latte",
    p_price_minor_units: "10500",
    p_sale_mode: "quantity",
    p_active: true,
  });
});

test("no repite un producto que ya está en el catálogo", () => {
  const { client } = renderStart({ products: [latte] });
  fireEvent.click(step(/Lo que vendes/));

  fireEvent.change(screen.getByLabelText("Producto"), { target: { value: "latte" } });
  fireEvent.change(screen.getByLabelText("Precio"), { target: { value: "9000" } });
  fireEvent.click(screen.getByRole("button", { name: "Agregar" }));

  expect(screen.getByRole("alert")).toHaveTextContent("Ya está en el catálogo.");
  expect(client.rpc).not.toHaveBeenCalled();
});

test("abre la caja con el efectivo inicial en este dispositivo", async () => {
  const { client, onRefresh } = renderStart();
  fireEvent.click(step(/Caja/));

  fireEvent.click(screen.getByRole("button", { name: /50\.000/ }));
  fireEvent.click(screen.getByRole("button", { name: "Abrir caja" }));

  await waitFor(() => expect(onRefresh).toHaveBeenCalled());
  expect(client.rpc).toHaveBeenCalledWith(
    "open_business_cash",
    expect.objectContaining({
      p_business_id: "biz-1",
      p_device_id: "device-1",
      p_actor_id: "user-1",
      p_opening_amount: "50000",
      p_participating_device_ids: ["device-1"],
    }),
  );
});

test("sin persona activa en el dispositivo, la caja lleva a prepararlo", () => {
  renderStart({ actorId: null });
  fireEvent.click(step(/Caja/));

  expect(screen.getByRole("link", { name: /Preparar este dispositivo/ })).toHaveAttribute(
    "href",
    "/configuracion#dispositivos",
  );
  expect(screen.queryByRole("button", { name: /Abrir caja/ })).not.toBeInTheDocument();
});

test("crear mesas activa el módulo y crea cada una", async () => {
  const { client, onRefresh } = renderStart();
  fireEvent.click(step(/Mesas/));

  fireEvent.change(screen.getByLabelText("Cuántas mesas"), { target: { value: "2" } });
  fireEvent.click(screen.getByRole("button", { name: "Crear 2 mesas" }));

  await waitFor(() => expect(onRefresh).toHaveBeenCalled());
  expect(client.rpc.mock.calls).toEqual([
    ["get_business_device_snapshot", expect.objectContaining({ p_business_id: "biz-1" })],
    [
      "update_business_configuration",
      expect.objectContaining({
        p_name: "Café Laurel",
        p_day_start: "04:00",
        p_enabled_modules: ["pedidos", "mesas"],
        p_margin_hours: 12,
        p_takeout_service_tracking: true,
      }),
    ],
    ["create_business_table", { p_business_id: "biz-1", p_name: "Mesa 01" }],
    ["create_business_table", { p_business_id: "biz-1", p_name: "Mesa 02" }],
  ]);
});

test("recuerda que no se atiende en mesas", () => {
  renderStart();
  fireEvent.click(step(/Mesas/));
  fireEvent.click(screen.getByRole("button", { name: "No atiendo en mesas" }));

  expect(step(/Mesas/)).toHaveTextContent("Sin mesas");
});

test("sin conexión no guarda nada", () => {
  const { client } = renderStart({ online: false });

  expect(screen.getByRole("button", { name: "Agregar" })).toBeDisabled();
  expect(screen.getByText("Guardar necesita conexión.")).toBeVisible();
  expect(client.rpc).not.toHaveBeenCalled();
});

test("con catálogo y caja abierta se puede hacer la primera venta", () => {
  renderStart({
    products: [latte],
    cashOpen: true,
    onCollect: vi.fn(),
  });

  expect(screen.getByText(/Ya puedes hacer/)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Venta directa" }));
  expect(screen.getByRole("group", { name: "Productos disponibles" })).toBeVisible();
});
