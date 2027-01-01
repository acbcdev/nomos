import { useState } from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import type { NewOperation, PendingOperation } from "@/sync/outbox";
import { copyWith } from "@/test/business-copy";
import { orderActions } from "./order-actions";
import { OrderBoard } from "./order-board";
import { ordersView } from "./orders-view";

const products = [
  ["p-1", "Torta de zanahoria", 45000, "Tortas"],
  ["p-2", "Pandebono", 2000, "Panadería"],
].map(([id, name, price, category]) => ({
  id,
  name,
  price,
  category,
  sale_mode: "quantity",
  active: true,
}));
// Thursday 10 December 2026, 11:05 in Bogotá.
const now = new Date("2026-12-10T16:05:00Z");

const order = {
  id: "o-1",
  operation_id: "o-1",
  number: 18,
  customer_name: "Laura Ríos",
  phone: "300 123 4567",
  due_date: "2026-12-12",
  due_time: "10:00:00",
  note: "Feliz cumpleaños",
  products: [{ product_id: "p-1", name: "Torta de zanahoria", quantity: 3, price: 45000 }],
  total: 135000,
  status: "pending",
};
const advance = (amount: number) => ({
  id: "pay-1",
  operation_id: "pay-1",
  order_id: "o-1",
  amount,
  method: "efectivo",
  status: "valid",
});

/** The real view and actions over an in-memory outbox, as the screen wires them. */
function renderBoard({
  changes = {},
  business = {},
  permissions = ["orders.write", "payments.write"],
  rejected = [] as PendingOperation[],
  online = true,
} = {}) {
  const copy = copyWith(
    { products, orders: [order], payments: [advance(40000)], ...changes },
    { modules: ["encargos"], ...business },
    permissions,
  );
  const recorded: PendingOperation[] = [];
  const onDiscard = vi.fn();
  function Screen() {
    const [pending, setPending] = useState(rejected);
    const view = ordersView(copy, pending, "u1");
    const actions = orderActions(view, async (operations: NewOperation[]) => {
      const added = operations.map(({ id = crypto.randomUUID(), type, data }) => ({
        id,
        type,
        data,
        businessId: "biz",
        userId: "u1",
        recordedAt: now.toISOString(),
      }));
      recorded.push(...added);
      setPending((current) => [...current, ...added]);
      return added.map(({ id }) => id);
    });
    return (
      <OrderBoard view={view} actions={actions} online={online} now={now} onDiscard={onDiscard} />
    );
  }
  render(<Screen />);
  const written = () => recorded.map(({ type, data }) => ({ type, data }));
  return { written, onDiscard };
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

test("entregar con saldo cobra solo el saldo, anota lo recibido y muestra el recibo", async () => {
  const { written } = renderBoard();
  fireEvent.click(screen.getByRole("button", { name: /Laura Ríos/ }));
  fireEvent.click(screen.getByRole("button", { name: /Entregar y cobrar/ }));
  fireEvent.change(screen.getByLabelText("Efectivo recibido"), { target: { value: "100000" } });
  fireEvent.click(screen.getByRole("button", { name: /Cobrar · cambio/ }));

  const receipt = await screen.findByRole("dialog", { name: "Recibo E-018" });
  expect(text(receipt)).toContain("Saldo cobrado $ 95.000 · Efectivo");
  expect(text(receipt)).toContain("Cambio $ 5.000");
  expect(written()).toEqual([
    {
      type: "payment.create",
      data: {
        order_id: "o-1",
        cash_register_id: "cash",
        method: "efectivo",
        amount: 95000,
        received: 100000,
      },
    },
    { type: "order.deliver", data: { order_id: "o-1" } },
  ]);
  fireEvent.click(screen.getByRole("button", { name: "Listo" }));
  expect(screen.getByRole("status")).toHaveTextContent("E-018 entregado · saldo");
  expect(screen.getByText("No hay encargos por entregar.")).toBeVisible();
  const delivered = screen.getByRole("region", { name: /Entregados hoy/ });
  expect(text(delivered)).toContain("Pagado · Efectivo");
});

test("un encargo pagado se entrega sin cobrar", async () => {
  const { written } = renderBoard({ changes: { payments: [advance(135000)] } });
  fireEvent.click(screen.getByRole("button", { name: /Laura Ríos/ }));
  fireEvent.click(screen.getByRole("button", { name: "Entregar" }));

  await screen.findByText("No hay encargos por entregar.");
  expect(written()).toEqual([{ type: "order.deliver", data: { order_id: "o-1" } }]);
});

test("con la caja cerrada no se puede cobrar el saldo", () => {
  renderBoard({ changes: { cash_registers: [] } });
  fireEvent.click(screen.getByRole("button", { name: /Laura Ríos/ }));

  expect(screen.getByRole("button", { name: /Entregar y cobrar/ })).toBeDisabled();
  expect(screen.getByText(/Abre la caja para cobrar/)).toBeVisible();
});

test("arma un encargo buscando productos y dice qué falta antes de guardar", async () => {
  const { written } = renderBoard();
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

  await waitFor(() =>
    expect(screen.getByRole("status")).toHaveTextContent("Encargo de Oficina guardado"),
  );
  // It shows at once, with no number until the business gives it one.
  expect(text(screen.getByRole("button", { name: /Oficina/ }))).toContain("Oficina · E-nuevo");
  expect(text(screen.getByRole("button", { name: /Oficina/ }))).toContain("Saldo $ 50.000");
  const [create, payment] = written();
  expect(create).toMatchObject({
    type: "order.create",
    data: {
      customer_name: "Oficina",
      due_date: "2026-12-12",
      due_time: "07:00",
      products: [{ product_id: "p-2", quantity: 50, price: 2000, name: "Pandebono" }],
    },
  });
  expect(payment).toMatchObject({
    type: "payment.create",
    data: { amount: 50000, received: 50000, method: "efectivo", cash_register_id: "cash" },
  });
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

test("el saldo puede cobrarse por Nequi", async () => {
  const { written } = renderBoard();
  fireEvent.click(screen.getByRole("button", { name: /Laura Ríos/ }));
  fireEvent.click(screen.getByRole("button", { name: /Entregar y cobrar/ }));
  fireEvent.click(screen.getByRole("button", { name: "Nequi" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirmé el pago por Nequi" }));

  await screen.findByRole("dialog", { name: "Recibo E-018" });
  expect(written()[0]).toMatchObject({ data: { method: "nequi", amount: 95000, received: 95000 } });
});

test("sin conexión se entrega y se cobra, solo en efectivo", async () => {
  const { written } = renderBoard({ online: false });
  fireEvent.click(screen.getByRole("button", { name: /Laura Ríos/ }));
  fireEvent.click(screen.getByRole("button", { name: /Entregar y cobrar/ }));
  expect(screen.queryByRole("button", { name: "Nequi" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Exacto" }));
  fireEvent.click(screen.getByRole("button", { name: "Cobrar exacto" }));

  await screen.findByRole("dialog", { name: "Recibo E-018" });
  expect(written()).toHaveLength(2);
});

test("si el negocio rechaza la entrega, el encargo sigue pendiente y se ve por qué", () => {
  const { onDiscard } = renderBoard({
    rejected: [
      {
        id: "x-1",
        type: "order.deliver",
        data: { order_id: "o-1" },
        businessId: "biz",
        userId: "u1",
        recordedAt: now.toISOString(),
        error: "Cobra el saldo antes de entregar",
      },
    ],
  });
  const rejected = screen.getByRole("list", { name: "Encargos por resolver" });
  expect(rejected).toHaveTextContent("Entrega de Laura Ríos sin registrar");
  expect(rejected).toHaveTextContent("Cobra el saldo antes de entregar");
  expect(screen.getByRole("button", { name: /Laura Ríos/ })).toBeVisible();
  fireEvent.click(within(rejected).getByRole("button", { name: "Descartar" }));
  expect(onDiscard).toHaveBeenCalledWith("x-1");
});

test("el enlace de Inicio abre el formulario y cancelar vuelve a la lista", () => {
  window.history.replaceState(null, "", "/encargos#nuevo");
  renderBoard();

  expect(screen.getByLabelText("Nuevo encargo")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: /Cancelar|Volver/ }));
  expect(screen.getByRole("button", { name: "Nuevo encargo" })).toBeVisible();
  expect(window.location.hash).toBe("");
});
