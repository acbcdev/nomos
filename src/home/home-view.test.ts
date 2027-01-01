import { expect, test, vi } from "vitest";
import type { NewOperation, PendingOperation } from "@/sync/outbox";
import { copyWith } from "@/test/business-copy";
import { homeActions } from "./home-actions";
import { homeView } from "./home-view";

/** Runs an action and returns the operations it left on the device. */
function writer() {
  const pending: PendingOperation[] = [];
  const keep = (operations: NewOperation[]) =>
    operations.map(({ id = crypto.randomUUID(), type, data }) => {
      pending.push({
        id,
        type,
        data,
        businessId: "biz",
        userId: "u1",
        recordedAt: "2027-01-01T13:00:00Z",
      });
      return id;
    });
  return {
    pending,
    recordAll: async (operations: NewOperation[]) => keep(operations),
    applyAll: async (operations: NewOperation[]) => (keep(operations), null),
  };
}

test("una venta directa queda cobrada, entregada y en la caja, sin cuentas abiertas", async () => {
  const copy = copyWith();
  const before = homeView(copy, [], "u1");
  expect(before.firstUse).toBe(true);

  const out = writer();
  const result = await homeActions(before, copy, out).collectDirectSale({
    items: [
      { productId: "p1", quantity: 2 },
      { productId: "p2", amountMinor: "1500" },
    ],
    receivedMinor: "10000",
  });

  expect(result.ok).toBe(true);
  const after = homeView(copy, out.pending, "u1");
  expect(after).toMatchObject({ firstUse: false, accounts: [], pending: 4 });
  expect(after.directSales).toMatchObject([
    { summary: "2 × Tinto, Pan suelto", method: "efectivo", total_minor_units: "5500" },
  ]);
  expect(after.cashSummary?.expected_amount_minor_units).toBe("15500");
});

test("si el negocio cobra antes de entregar, la entrega va después del cobro", async () => {
  const copy = copyWith({}, { counter_payment_timing: "before_service", cash_entry_mode: "exact" });
  const out = writer();
  await homeActions(homeView(copy, [], "u1"), copy, out).collectDirectSale({
    items: [{ productId: "p1", quantity: 1 }],
    receivedMinor: "5000",
  });
  expect(out.pending.map(({ type }) => type)).toEqual([
    "account.create",
    "item.add",
    "payment.create",
    "item.deliver",
  ]);
  expect(out.pending[2]!.data).toMatchObject({ amount: 2000, received: 2000 });
});

test("sin conexión no cobra por otro medio", async () => {
  vi.spyOn(navigator, "onLine", "get").mockReturnValueOnce(false);
  const copy = copyWith();
  const out = writer();
  const result = await homeActions(homeView(copy, [], "u1"), copy, out).collectDirectSale({
    items: [{ productId: "p1", quantity: 1 }],
    receivedMinor: "2000",
    method: "nequi",
  });
  expect(result.ok).toBe(false);
  expect(out.pending).toEqual([]);
});

test("quitar un producto conserva su categoría y crear mesas enciende el módulo", async () => {
  const copy = copyWith({}, { modules: ["pedidos"] });
  const view = homeView(copy, [], "u1");
  const out = writer();
  const actions = homeActions(view, copy, out);
  await actions.saveProduct(view.products.find(({ id }) => id === "p1")!, false);
  await actions.createTables(2);
  expect(out.pending.map(({ type }) => type)).toEqual([
    "product.save",
    "business.save",
    "floor.save",
  ]);
  expect(out.pending[0]!.data).toMatchObject({ product_id: "p1", category: "Café", active: false });
  expect(out.pending[1]!.data).toEqual({ modules: ["pedidos", "mesas"] });
});

test("sin permisos de caja no se afirma si está abierta ni se muestra su dinero", () => {
  const view = homeView(copyWith({ cash_registers: [] }, {}, ["accounts.write"]), [], "u1");
  expect(view).toMatchObject({ cashStatus: "unknown", cashSummary: null, firstUse: false });
  expect(view.links.map(({ key }) => key)).toEqual(["pedidos"]);
});

test("las existencias son la suma de los movimientos", () => {
  const view = homeView(
    copyWith({
      inventory_items: [{ id: "i1", name: "Harina", unit: "g", active: true }],
      inventory_movements: [
        { inventory_item_id: "i1", quantity: 500 },
        { inventory_item_id: "i1", quantity: -700 },
      ],
    }),
    [],
    "u1",
  );
  expect(view.stock).toEqual([{ name: "Harina", unit: "g", quantity: -200 }]);
});

test("lo rechazado se separa de lo pendiente", () => {
  const rejected = {
    id: "x",
    type: "cash.movement",
    data: {},
    recordedAt: "2027-01-01T13:00:00Z",
    error: "Permiso requerido",
  } as PendingOperation;
  expect(homeView(copyWith(), [rejected], "u1")).toMatchObject({
    pending: 0,
    rejected: [{ id: "x" }],
  });
});
