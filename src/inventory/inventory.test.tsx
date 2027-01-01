import { useState } from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import type { NewOperation, PendingOperation } from "@/sync/outbox";
import { copyWith } from "@/test/business-copy";
import { inventoryActions } from "./inventory-actions";
import { InventoryBoard } from "./inventory-board";
import { inventoryView } from "./inventory-view";

const now = new Date().toISOString();
const item = (id: string, name: string, unit: string, changes = {}) => ({
  id,
  name,
  unit,
  kind: "ingredient",
  product_id: null,
  active: true,
  ...changes,
});
const movement = (id: string, itemId: string, type: string, quantity: number, changes = {}) => ({
  id,
  operation_id: id,
  inventory_item_id: itemId,
  type,
  quantity,
  cost: null,
  package_quantity: null,
  package_content: null,
  expense_id: null,
  account_item_id: null,
  reason: null,
  ...changes,
});
const stocked = {
  inventory_items: [item("milk", "Leche", "l"), item("coffee", "Café", "kg")],
  inventory_movements: [
    movement("m1", "milk", "purchase", 24, {
      package_quantity: 4,
      package_content: 6,
      cost: 96000,
    }),
    movement("m2", "milk", "consumption", -0.1),
    movement("m3", "milk", "consumption", -0.2),
  ],
  operations: ["m1", "m2", "m3"].map((id) => ({
    id,
    type: "x",
    member_id: "m1",
    recorded_at: now,
  })),
};

/** The real view and actions over an in-memory outbox, as the screen wires them. */
function renderBoard({
  changes = {},
  permissions = ["inventory.write", "inventory.adjust"],
  online = true,
  answer = null as string | null,
} = {}) {
  const copy = copyWith({ ...stocked, ...changes }, {}, permissions);
  const recorded: NewOperation[] = [];
  const applyNow = vi.fn(async () => answer);
  function Screen() {
    const [pending, setPending] = useState<PendingOperation[]>([]);
    const actions = inventoryActions({
      applyNow,
      recordAll: async (operations) => {
        recorded.push(...operations);
        const added = operations.map(({ type, data }) => ({
          id: crypto.randomUUID(),
          type,
          data,
          businessId: "biz",
          userId: "u1",
          recordedAt: now,
        }));
        setPending((current) => [...current, ...added]);
        return added.map(({ id }) => id);
      },
    });
    const view = inventoryView(copy, pending, "u1");
    return <InventoryBoard view={view} actions={actions} online={online} onDiscard={() => {}} />;
  }
  render(<Screen />);
  return { recorded, applyNow };
}
const click = (name: string | RegExp, within_: HTMLElement = document.body) =>
  fireEvent.click(within(within_).getByRole("button", { name }));
const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

test("muestra existencias, lo que falta y junta en una línea lo que consumieron las ventas", () => {
  renderBoard();
  const stock = screen.getByRole("complementary", { name: "Saldos" });
  expect(within(stock).getByRole("button", { name: "Leche 23,7 l" })).toBeVisible();
  expect(within(stock).getByRole("region", { name: "Por reponer" })).toHaveTextContent("Café");

  const today = screen.getByRole("region", { name: /Hoy/ });
  expect(within(today).getAllByRole("listitem")).toHaveLength(2);
  expect(today).toHaveTextContent("Consumo por ventas · 2 entregas");
  expect(today).toHaveTextContent("-0,3 l");
});

test("una compra propone el último paquete y cambia el saldo al instante, aun sin conexión", async () => {
  const { recorded } = renderBoard({ online: false });
  click(/^Leche/);
  click("Registrar entrada", screen.getByRole("region", { name: "Ficha de Leche" }));
  expect(screen.getByLabelText("Contenido de cada paquete")).toHaveValue(6);
  // Milk is never bought by weight.
  expect(within(screen.getByLabelText("Unidad")).getAllByRole("option")).toHaveLength(2);
  type("Paquetes", "2");
  type("Costo total (opcional)", "50000");
  expect(screen.getByText(/Entran 12 l. Quedarán 35,7 l/)).toBeVisible();
  click("Guardar entrada");

  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(recorded).toEqual([
    {
      type: "inventory.entry",
      data: {
        inventory_item_id: "milk",
        type: "purchase",
        unit: "l",
        package_quantity: 2,
        package_content: 6,
        cost: 50000,
      },
    },
  ]);
  expect(screen.getByRole("button", { name: "Leche 35,7 l" })).toBeVisible();
  expect(screen.getByText("Por sincronizar")).toBeVisible();
});

test("una merma necesita motivo y descuenta", async () => {
  const { recorded } = renderBoard();
  click("Ajustar");
  type("Artículo", "milk");
  type(/^Cantidad/, "3.7");
  type("Motivo", "   ");
  fireEvent.submit(screen.getByLabelText("Motivo").closest("form")!);
  expect(await screen.findByRole("alert")).toHaveTextContent("Escribe el motivo.");
  type("Motivo", "Se rompió una bolsa");
  click("Registrar ajuste");

  expect(await screen.findByRole("button", { name: "Leche 20 l" })).toBeVisible();
  expect(recorded[0]).toMatchObject({ data: { type: "loss", quantity: 3.7 } });
});

test("el conteo se compara con el servidor: pide conexión y muestra el rechazo", async () => {
  const { applyNow, recorded } = renderBoard({ answer: "Artículo activo no encontrado" });
  click("Ajustar");
  click("Conteo físico");
  type("Artículo", "milk");
  type(/^Cantidad que hay/, "20");
  expect(screen.getByText("Faltan 3,7 l frente a lo registrado.")).toBeVisible();
  click("Registrar ajuste");

  expect(await screen.findByRole("alert")).toHaveTextContent("Artículo activo no encontrado");
  expect(applyNow).toHaveBeenCalledWith("inventory.adjust", {
    inventory_item_id: "milk",
    type: "count",
    quantity: 20,
    reason: "Conteo físico",
  });
  expect(recorded).toHaveLength(0);
});

test("solo vuelve a existencias lo que se entregó y no ha vuelto", () => {
  renderBoard({
    changes: {
      inventory_items: [
        ...stocked.inventory_items,
        item("i-tinto", "Tinto", "unit", { kind: "product", product_id: "p1" }),
      ],
      accounts: [{ id: "a1", name: "Luis" }],
      account_items: [
        { id: "l1", account_id: "a1", product_id: "p1", name: "Tinto", delivered_quantity: 3 },
        { id: "l2", account_id: "a1", product_id: "p1", name: "Tinto", delivered_quantity: 1 },
      ],
      inventory_movements: [
        movement("r1", "i-tinto", "return", 1, { account_item_id: "l1" }),
        movement("r2", "i-tinto", "return", 1, { account_item_id: "l2" }),
      ],
    },
  });
  click("Ajustar");
  click("Devolución");
  type("Artículo", "i-tinto");
  const sales = within(screen.getByLabelText("Venta de donde volvió")).getAllByRole("option");
  expect(sales.map(({ textContent }) => textContent)).toEqual([
    "Selecciona la venta",
    "Luis · 2 × Tinto",
  ]);
});

test("administración añade artículos y vincula recetas al elegirlas", async () => {
  const { applyNow } = renderBoard({
    changes: {
      recipes: [
        { id: "r1", version: 1, name: "Tinto viejo", yield_quantity: 1, yield_unit: "unit" },
        { id: "r1", version: 2, name: "Tinto", yield_quantity: 2, yield_unit: "unit" },
        { id: "r2", version: 1, name: "Salsa", yield_quantity: 1, yield_unit: "l" },
      ],
    },
  });
  click("Administración");
  const recipe = screen.getByLabelText("Tinto");
  expect(
    within(recipe)
      .getAllByRole("option")
      .map(({ textContent }) => textContent),
  ).toEqual(["Sin receta", "Tinto · 2 u"]);
  fireEvent.change(recipe, { target: { value: "r1" } });
  expect(await screen.findByText("Receta vinculada.")).toBeVisible();
  expect(applyNow).toHaveBeenCalledWith("product.recipe", { product_id: "p1", recipe_id: "r1" });

  type("Tipo", "product");
  // What is sold by amount cannot be counted.
  expect(within(screen.getByLabelText("Producto")).getAllByRole("option")).toHaveLength(2);
  type("Producto", "p1");
  click("Añadir a Inventario");
  await waitFor(() =>
    expect(applyNow).toHaveBeenCalledWith("inventory.item", {
      name: "Tinto",
      kind: "product",
      unit: "unit",
      product_id: "p1",
    }),
  );
});
