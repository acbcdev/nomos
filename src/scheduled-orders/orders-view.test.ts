import { expect, test } from "vitest";
import { copyWith } from "@/test/business-copy";
import { ordersFrom } from "./orders-view";

const order = (id: string, changes = {}) => ({
  id,
  operation_id: id,
  number: 1,
  customer_name: id,
  phone: "",
  due_date: "2027-01-03",
  due_time: "10:00:00",
  note: "",
  products: [],
  total: 1000,
  status: "pending",
  ...changes,
});
const payment = (id: string, changes = {}) => ({
  id,
  operation_id: id,
  order_id: "a",
  amount: 400,
  method: "efectivo",
  status: "valid",
  ...changes,
});

test("lo devuelto o cobrado dos veces no cuenta como pagado", () => {
  const copy = copyWith({
    orders: [order("a")],
    payments: [payment("p1"), payment("p2"), payment("p3", { status: "duplicate" })],
    refunds: [{ id: "r1", payment_id: "p2", amount: 150, status: "valid" }],
  });
  expect(ordersFrom(copy, [])[0]?.advance_minor_units).toBe("650");
});

test("van primero las próximas entregas; lo entregado, con la fecha que este miembro puede leer", () => {
  const copy = copyWith({
    orders: [
      order("a", { status: "delivered" }),
      order("later"),
      order("sooner", { due_time: "08:00:00" }),
    ],
    payments: [payment("p1", { amount: 1000 })],
    operations: [{ id: "p1", type: "payment.create", recorded_at: "2027-01-02T12:00:00Z" }],
  });
  const orders = ordersFrom(copy, []);
  expect(orders.map(({ id }) => id)).toEqual(["sooner", "later", "a"]);
  expect(orders[2]?.delivered_at).toBe("2027-01-02T12:00:00Z");
});
