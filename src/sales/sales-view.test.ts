import { expect, test } from "vitest";
import type { PendingOperation, Operations } from "@/sync/outbox";
import type { BusinessCopy } from "@/sync/read-business";
import { salesView } from "./sales-view";

const copy = {
  id: "biz",
  business: {
    id: "biz",
    name: "Café",
    currency: "COP",
    locale: "es-CO",
    accent: "menta",
    modules: ["pedidos", "mesas"],
    areas: [],
    cash_entry_mode: "received",
    counter_payment_timing: "after_service",
    takeout_payment_timing: "after_service",
    counter_service_tracking: true,
    takeout_service_tracking: true,
    refund_mode: "total_and_items",
  },
  members: [{ id: "m1", user_id: "u1", email: "a@b.co", name: "Ana" }],
  member_names: [
    { id: "m1", name: "Ana" },
    { id: "m2", name: "Beto" },
  ],
  products: [
    { id: "p1", name: "Tinto", price: 2000, sale_mode: "quantity", active: true },
    { id: "p2", name: "Pan suelto", price: 0, sale_mode: "amount", active: true },
  ],
  tables: [{ id: "t1", name: "Mesa 1", shape: "cuadrada", removed_at: null }],
  accounts: [],
  account_items: [],
  payments: [],
  refunds: [],
  cash_registers: [],
  cash_movements: [],
  expenses: [],
  operations: [],
} as unknown as BusinessCopy;

let clock = 0;
function op<Type extends keyof Operations>(
  id: string,
  type: Type,
  data: Operations[Type],
): PendingOperation {
  const recordedAt = new Date(Date.UTC(2027, 0, 1, 12, 0, ++clock)).toISOString();
  return { id, businessId: "biz", userId: "u1", type, data, recordedAt };
}

const sale = [
  op("cash", "cash.open", { opening_amount: 10000 }),
  op("acc", "account.create", { name: "Luis", mode: "counter", table_id: "t1" }),
  op("line", "item.add", { account_id: "acc", product_id: "p1", quantity: 3 }),
  op("bread", "item.add", { account_id: "acc", product_id: "p2", amount: 1500 }),
];

test("una venta sin sincronizar se ve completa: cuenta, líneas, mesa y caja", () => {
  const view = salesView(copy, sale);

  expect(view.accounts).toMatchObject([{ id: "acc", name: "Luis", status: "open" }]);
  expect(view.items.acc).toMatchObject([
    { id: "line", quantity: 3, line_total_minor_units: "6000", service_status: "pending" },
    { id: "bread", quantity: null, line_total_minor_units: "1500" },
  ]);
  expect(view.tables[0]).toMatchObject({ status: "occupied" });
  expect(view.cashSummary).toMatchObject({ expected_amount_minor_units: "10000" });
});

test("preparar, entregar, cancelar y separar cambian solo las unidades pedidas", () => {
  const view = salesView(copy, [
    ...sale,
    op("other", "account.create", { name: "Eva", mode: "counter", table_id: "t1" }),
    op("o1", "item.prepare", { account_item_id: "line", quantity: 2 }),
    op("o2", "item.deliver", { account_item_id: "line", quantity: 1 }),
    op("moved", "item.move", { account_item_id: "line", account_id: "other", quantity: 1 }),
    op("o3", "item.cancel", { account_item_id: "bread", reason: "se cayó" }),
  ]);

  expect(view.items.acc).toMatchObject([
    { quantity: 2, line_total_minor_units: "4000", ready_quantity: 1, delivered_quantity: 1 },
  ]);
  expect(view.items.other).toMatchObject([
    { id: "moved", quantity: 1, line_total_minor_units: "2000" },
  ]);
});

test("cobrar cierra la cuenta, deja recibo y suma al efectivo; el reembolso lo resta", () => {
  const paid = [
    ...sale,
    op("pay", "payment.create", {
      account_id: "acc",
      cash_register_id: "cash",
      method: "efectivo",
      amount: 7500,
      received: 10000,
    }),
  ];
  const view = salesView(copy, paid);

  expect(view.accounts).toMatchObject([{ id: "acc", status: "paid" }]);
  expect(view.paidAccounts).toMatchObject([{ id: "acc", name: "Luis" }]);
  expect(view.receipts.acc).toMatchObject({
    payment: { total_minor_units: "7500", change_minor_units: "2500" },
    issuer: "Ana",
    syncStatus: "pending",
  });
  expect(view.cashSummary?.expected_amount_minor_units).toBe("17500");

  const refunded = salesView(copy, [
    ...paid,
    op("ref", "refund.create", {
      payment_id: "pay",
      cash_register_id: "cash",
      amount: 7500,
      reason: "error",
    }),
  ]);
  expect(refunded.cashSummary?.expected_amount_minor_units).toBe("10000");
});

test("lo que registró otro miembro se muestra aunque su operación no llegue", () => {
  const view = salesView(
    {
      ...copy,
      accounts: [
        { id: "otra", operation_id: "ajena", name: "Sol", mode: "counter", status: "open" },
      ] as BusinessCopy["accounts"],
    },
    [],
  );

  expect(view.accounts).toMatchObject([{ name: "Sol", created_at: "" }]);
});

test("el recibo de otro miembro lleva su nombre", () => {
  const view = salesView(
    {
      ...copy,
      accounts: [{ id: "otra", name: "Sol", status: "paid" }] as BusinessCopy["accounts"],
      operations: [{ id: "cobro", member_id: "m2", recorded_at: "2027-01-01T10:00:00Z" }],
      payments: [
        {
          id: "pago",
          operation_id: "cobro",
          account_id: "otra",
          amount: 100,
          received: 100,
          status: "valid",
        },
      ],
    } as unknown as BusinessCopy,
    [],
  );

  expect(view.receipts.otra).toMatchObject({ issuer: "Beto" });
});

test("una operación rechazada no se muestra como hecha, y cerrar la caja la quita", () => {
  expect(salesView(copy, [{ ...sale[1]!, error: "no" }]).accounts).toEqual([]);
  const closed = [
    ...sale,
    op("close", "cash.close", { cash_register_id: "cash", counted_amount: 10000 }),
  ];
  expect(salesView(copy, closed).cash).toBeNull();
});
