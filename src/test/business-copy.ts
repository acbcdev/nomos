import type { BusinessCopy } from "@/sync/read-business";

const everything = [
  "businesses.write",
  "products.write",
  "accounts.write",
  "payments.write",
  "cash_registers.write",
  "tables.write",
  "inventory.write",
  "expenses.write",
];

/** A small business with its cash open, for user u1. */
export function copyWith(changes: object = {}, business: object = {}, permissions = everything) {
  return {
    id: "biz",
    business: {
      id: "biz",
      name: "Café",
      currency: "COP",
      locale: "es-CO",
      time_zone: "America/Bogota",
      modules: ["pedidos", "mesas", "inventario", "gastos"],
      payment_methods: ["nequi"],
      nequi_account: "300",
      breb_key: "",
      areas: [],
      cash_entry_mode: "received",
      counter_payment_timing: "after_service",
      counter_service_tracking: true,
      ...business,
    },
    members: [{ id: "m1", user_id: "u1", email: "a@b.co", name: "Ana", permissions }],
    member_names: [{ id: "m1", name: "Ana" }],
    products: [
      {
        id: "p1",
        name: "Tinto",
        price: 2000,
        sale_mode: "quantity",
        active: true,
        category: "Café",
      },
      { id: "p2", name: "Pan suelto", price: 0, sale_mode: "amount", active: true },
    ],
    tables: [{ id: "t1", name: "Mesa 1", shape: "cuadrada", removed_at: null }],
    accounts: [],
    account_items: [],
    orders: [],
    payments: [],
    refunds: [],
    cash_registers: [{ id: "cash", operation_id: "o-cash", opening_amount: 10000 }],
    cash_movements: [],
    expenses: [],
    inventory_items: [],
    inventory_movements: [],
    notes: [],
    recipes: [],
    operations: [{ id: "o-cash", member_id: "m1", recorded_at: "2027-01-01T12:00:00Z" }],
    ...changes,
  } as unknown as BusinessCopy;
}
