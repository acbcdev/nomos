import { describe, expect, it } from "vitest";
import { describeSalesTables } from "./table-views";

const timings = { counter: "after_service", takeout: "before_service" } as const;
const pending = {
  quantity: 2,
  service_status: "pending",
  ready_quantity: 1,
  delivered_quantity: 1,
};

describe("describeSalesTables", () => {
  it("keeps payment and delivery separate in a shared table", () => {
    const [table] = describeSalesTables(
      [{ id: "m2", name: "Mesa 2", status: "occupied" }],
      [
        {
          id: "pablo",
          name: "Pablo",
          table_id: "m2",
          service_mode: "counter",
          payment_timing_at_open: "before_service",
          service_tracking_at_open: true,
        },
        {
          id: "camila",
          name: "Camila",
          table_id: "m2",
          status: "paid",
          service_mode: "counter",
          service_tracking_at_open: true,
        },
      ],
      { pablo: [pending], camila: [pending] },
      timings,
    );
    expect(table.attention).toBe("deliver");
    expect(table.accounts).toEqual([
      { id: "pablo", name: "Pablo", paid: false, attention: "pay" },
      { id: "camila", name: "Camila", paid: true, attention: "deliver" },
    ]);
  });

  it("does not treat completed service as either payment or table release", () => {
    const accounts = [
      {
        id: "finished",
        name: "Ana",
        table_id: "m1",
        status: "paid",
        service_status: "completed",
        service_mode: "counter",
      },
      { id: "unpaid", name: "Luis", table_id: "m2", status: "open", service_mode: "counter" },
      {
        id: "cancelled",
        name: "Sara",
        table_id: "m3",
        status: "cancelled",
        service_mode: "counter",
      },
    ] as const;
    const [first, second, third] = describeSalesTables(
      [
        { id: "m1", name: "Mesa 1", status: "occupied" },
        { id: "m2", name: "Mesa 2", status: "occupied" },
        { id: "m3", name: "Mesa 3", status: "available" },
      ],
      accounts,
      { unpaid: [{ quantity: null, service_status: "delivered" }] },
      timings,
    );
    expect(first).toMatchObject({ attention: "release", accounts: [] });
    expect(second.attention).toBe("pay");
    expect(third).toMatchObject({ attention: "available", accounts: [] });
  });

  it("only labels captured products when a copy of the account lines is available", () => {
    const [table] = describeSalesTables(
      [{ id: "m1", name: "Mesa 1", status: "occupied" }],
      [
        { id: "unknown", name: "Ana", table_id: "m1", service_mode: "counter" },
        { id: "draft", name: "Luis", table_id: "m1", service_mode: "counter" },
        {
          id: "prep",
          name: "Pablo",
          table_id: "m1",
          service_mode: "counter",
          service_tracking_at_open: true,
        },
      ],
      { draft: [], prep: [{ ...pending, ready_quantity: 0 }] },
      timings,
    );
    expect(table.accounts.map((account) => account.attention)).toEqual([
      "active",
      "capture",
      "prepare",
    ]);
  });
});
