import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { OrderBoard } from "./order-board";
import type { ScheduledOrder } from "./order-model";

const business = { id: "biz-1", locale: "es-CO", currency: "COP", time_zone: "America/Bogota" };
const products = [
  {
    id: "p-1",
    name: "Torta de zanahoria",
    price_minor_units: "45000",
    sale_mode: "quantity",
    active: true,
    category: "Tortas",
  },
  {
    id: "p-2",
    name: "Pandebono",
    price_minor_units: "2000",
    sale_mode: "quantity",
    active: true,
    category: "Panadería",
  },
];
// Thursday 10 December 2026, 11:05 in Bogotá.
const now = new Date("2026-12-10T16:05:00Z");

const order = (patch: Partial<ScheduledOrder>): ScheduledOrder => ({
  id: "o-1",
  number: 18,
  customer_name: "Laura Ríos",
  customer_phone: "300 123 4567",
  due_date: "2026-12-12",
  due_time: "10:00:00",
  note: "Feliz cumpleaños",
  items: [
    {
      product_id: "p-1",
      name: "Torta de zanahoria",
      quantity: 3,
      unit_price_minor_units: "45000",
    },
  ],
  total_minor_units: "135000",
  advance_minor_units: "40000",
  status: "pending",
  delivered_at: null,
  ...patch,
});

function renderBoard(props: Partial<Parameters<typeof OrderBoard>[0]> = {}) {
  const client = { rpc: vi.fn().mockResolvedValue({ data: { number: 19 }, error: null }) };
  const onRefresh = vi.fn();
  render(
    <OrderBoard
      client={client as never}
      business={business}
      products={products}
      orders={[order({})]}
      cashOpen
      canCollect
      actorId="user-1"
      deviceId="device-1"
      online
      now={now}
      onRefresh={onRefresh}
      {...props}
    />,
  );
  return { client, onRefresh };
}
const text = (element: HTMLElement) => element.textContent!.replaceAll(/\s/g, " ");

test("resume lo próximo, lo que falta por cobrar y lo que hay que preparar", () => {
  renderBoard();
  const summary = screen.getByRole("complementary", { name: "Resumen de encargos" });

  expect(text(summary)).toContain("en 2 días · Laura Ríos");
  expect(text(summary)).toContain("$ 95.000");
  expect(text(summary)).toContain("anticipos recibidos $ 40.000");
  expect(text(summary)).toContain("Torta de zanahoria3");
});

test("un encargo se abre en su fila y muestra su saldo", () => {
  renderBoard();
  fireEvent.click(screen.getByRole("button", { name: /Laura Ríos/ }));
  const detail = screen.getByRole("region", { name: "Encargo E-018" });

  expect(text(detail)).toContain("300 123 4567");
  expect(text(detail)).toContain("Feliz cumpleaños");
  expect(text(detail)).toContain("Saldo por cobrar$ 95.000");
});

test("entregar con saldo cobra solo el saldo", async () => {
  const { client, onRefresh } = renderBoard();
  fireEvent.click(screen.getByRole("button", { name: /Laura Ríos/ }));
  fireEvent.click(screen.getByRole("button", { name: /Entregar y cobrar/ }));
  fireEvent.click(screen.getByRole("button", { name: "Exacto" }));
  fireEvent.click(screen.getByRole("button", { name: "Cobrar exacto" }));

  await waitFor(() => expect(onRefresh).toHaveBeenCalled());
  expect(client.rpc).toHaveBeenCalledWith(
    "deliver_business_scheduled_order",
    expect.objectContaining({
      p_business_id: "biz-1",
      p_order_id: "o-1",
      p_device_id: "device-1",
      p_actor_id: "user-1",
    }),
  );
  fireEvent.click(await screen.findByRole("button", { name: "Listo" }));
  expect(screen.getByRole("status")).toHaveTextContent("E-018 entregado · saldo");
});

test("un encargo pagado se entrega sin cobrar", async () => {
  const { client } = renderBoard({ orders: [order({ advance_minor_units: "135000" })] });
  fireEvent.click(screen.getByRole("button", { name: /Laura Ríos/ }));
  fireEvent.click(screen.getByRole("button", { name: "Entregar" }));

  await waitFor(() =>
    expect(client.rpc).toHaveBeenCalledWith("deliver_business_scheduled_order", expect.anything()),
  );
});

test("con la caja cerrada no se puede cobrar el saldo", () => {
  renderBoard({ cashOpen: false });
  fireEvent.click(screen.getByRole("button", { name: /Laura Ríos/ }));

  expect(screen.getByRole("button", { name: /Entregar y cobrar/ })).toBeDisabled();
  expect(screen.getByText(/Abre la caja para cobrar/)).toBeVisible();
});

test("arma un encargo buscando productos y dice qué falta antes de guardar", async () => {
  const { client, onRefresh } = renderBoard();
  fireEvent.click(screen.getByRole("button", { name: "Nuevo encargo" }));
  const panel = screen.getByRole("complementary", { name: "Nuevo encargo" });

  expect(within(panel).getByText(/Falta:/)).toHaveTextContent(
    "Falta: cliente, productos, fecha y hora.",
  );

  const search = screen.getByRole("searchbox", { name: "Buscar producto" });
  fireEvent.change(search, { target: { value: "pande" } });
  fireEvent.keyDown(search, { key: "Enter" });
  fireEvent.change(within(panel).getByLabelText("Cantidad de Pandebono"), {
    target: { value: "50" },
  });
  fireEvent.change(within(panel).getByLabelText("Nombre"), { target: { value: " Oficina " } });
  fireEvent.click(within(panel).getByRole("button", { name: "Sábado" }));
  fireEvent.change(within(panel).getByLabelText("Hora de entrega"), {
    target: { value: "07:00" },
  });
  fireEvent.click(within(panel).getByRole("button", { name: "Mitad" }));
  fireEvent.click(within(panel).getByRole("button", { name: /Guardar encargo/ }));

  await waitFor(() => expect(onRefresh).toHaveBeenCalled());
  expect(client.rpc).toHaveBeenCalledWith(
    "create_business_scheduled_order",
    expect.objectContaining({
      p_customer_name: "Oficina",
      p_due_date: "2026-12-12",
      p_due_time: "07:00",
      p_items: [{ product_id: "p-2", quantity: 50 }],
      p_advance: "50000",
    }),
  );
  expect(screen.getByRole("status")).toHaveTextContent("E-019 guardado");
});

test("no guarda una hora que ya pasó ni un anticipo mayor que el total", () => {
  renderBoard();
  fireEvent.click(screen.getByRole("button", { name: "Nuevo encargo" }));
  const panel = screen.getByRole("complementary", { name: "Nuevo encargo" });

  fireEvent.click(screen.getByRole("button", { name: /Agregar Torta de zanahoria/ }));
  fireEvent.change(within(panel).getByLabelText("Nombre"), { target: { value: "Ana" } });
  fireEvent.change(within(panel).getByLabelText("Fecha"), { target: { value: "2026-12-10" } });
  fireEvent.change(within(panel).getByLabelText("Hora de entrega"), {
    target: { value: "10:00" },
  });
  fireEvent.change(within(panel).getByLabelText("Anticipo (opcional)"), {
    target: { value: "90000" },
  });

  expect(within(panel).getByText(/Falta:/)).toHaveTextContent(
    "una hora que no haya pasado, un anticipo que no supere el total",
  );
  expect(within(panel).getByRole("button", { name: /Guardar encargo/ })).toBeDisabled();
});

test("el saldo puede cobrarse por Nequi aunque la caja esté cerrada", async () => {
  const { client } = renderBoard({
    cashOpen: false,
    payment: { methods: ["nequi"], nequi: "", breb: "" },
  });
  fireEvent.click(screen.getByRole("button", { name: /Laura Ríos/ }));
  fireEvent.click(screen.getByRole("button", { name: /Entregar y cobrar/ }));
  fireEvent.click(screen.getByRole("button", { name: "Nequi" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirmé el pago por Nequi" }));

  await waitFor(() =>
    expect(client.rpc).toHaveBeenCalledWith(
      "deliver_business_scheduled_order",
      expect.objectContaining({ p_method: "nequi" }),
    ),
  );
});

test("tras entregar y cobrar muestra el recibo y un reintento no duplica la operación", async () => {
  const { client } = renderBoard();
  client.rpc.mockResolvedValueOnce({ data: null, error: { message: "Sin respuesta" } });
  const deliver = async () => {
    fireEvent.click(screen.getByRole("button", { name: /Entregar y cobrar/ }));
    fireEvent.click(screen.getByRole("button", { name: "Exacto" }));
    fireEvent.click(screen.getByRole("button", { name: "Cobrar exacto" }));
  };
  fireEvent.click(screen.getByRole("button", { name: /Laura Ríos/ }));

  await deliver();
  await screen.findByRole("alert");
  await deliver();

  const receipt = await screen.findByRole("dialog", { name: "Recibo E-018" });
  expect(text(receipt)).toContain("Saldo cobrado $ 95.000 · Efectivo");
  const [first, second] = client.rpc.mock.calls.map(([, args]) => args.p_operation_id);
  expect(second).toBe(first);
});
