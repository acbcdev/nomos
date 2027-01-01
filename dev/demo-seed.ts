import { randomUUID } from "node:crypto";
import type { Operations } from "../src/sync/outbox.ts";

/** What the seed needs: it writes only through the same functions the app calls. */
type Backend = {
  user: (email: string) => Promise<string>;
  rpc: (
    claims: { sub: string } | null,
    name: string,
    args: Record<string, unknown>,
  ) => Promise<unknown>;
};

export const demoEmail = "demo@nomos.test";
export const demoCode = "123456";

const cells = (fromCol: number, toCol: number, fromRow: number, toRow: number) => {
  const all: { col: number; row: number }[] = [];
  for (let row = fromRow; row <= toRow; row++)
    for (let col = fromCol; col <= toCol; col++) all.push({ col, row });
  return all;
};

/** A café in the middle of its shift: something to look at on every screen. */
export async function seed(backend: Backend) {
  const sub = await backend.user(demoEmail);
  const business = (await backend.rpc({ sub }, "create_business", {
    p_name: "Café La Esquina",
    p_member_name: "Camila Gómez",
  })) as string;

  // Recorded a little apart and ending now, so lists sorted by time read like a real shift.
  let moment = Date.now() - 3 * 3_600_000;
  async function apply<Type extends keyof Operations>(type: Type, data: Operations[Type]) {
    const id = randomUUID();
    moment += 150_000;
    await backend.rpc({ sub }, "apply_operation", {
      p_id: id,
      p_business_id: business,
      p_type: type,
      p_data: data,
      p_recorded_at: new Date(Math.min(moment, Date.now())).toISOString(),
    });
    return id;
  }

  await apply("business.save", {
    modules: ["pedidos", "mesas", "encargos", "inventario", "gastos", "notas"],
    payment_methods: ["nequi", "breb", "tarjeta"],
    nequi_account: "300 000 0000",
    breb_key: "@cafelaesquina",
    refund_mode: "total_and_items",
  });
  await apply("member.invite", {
    name: "Andrés Ruiz",
    email: "andres@nomos.test",
    permissions: ["accounts.write", "payments.write"],
  });

  const products: Record<string, string> = {};
  for (const [name, price, category] of [
    ["Tinto", 2500, "Bebidas"],
    ["Latte", 7500, "Bebidas"],
    ["Capuchino", 7000, "Bebidas"],
    ["Jugo de mora", 6500, "Bebidas"],
    ["Agua", 3000, "Bebidas"],
    ["Pandebono", 3000, "Panadería"],
    ["Croissant", 5500, "Panadería"],
    ["Almojábana", 3200, "Panadería"],
    ["Torta de zanahoria", 8500, "Postres"],
    ["Cheesecake de maracuyá", 9800, "Postres"],
    ["Sándwich de pollo", 14500, "Cocina"],
    ["Huevos pericos", 11000, "Cocina"],
  ] as const)
    products[name] = await apply("product.save", { name, price, category, sale_mode: "quantity" });
  await apply("product.save", {
    name: "Pan surtido",
    price: 0,
    category: "Panadería",
    sale_mode: "amount",
  });

  const tables = [
    ["Mesa 1", "redonda", "Salón", 1, 1],
    ["Mesa 2", "cuadrada", "Salón", 2, 1],
    ["Mesa 3", "rectangular", "Salón", 3, 1],
    ["Mesa 4", "cuadrada", "Salón", 1, 2],
    ["Mesa 5", "sofa", "Salón", 2, 2],
    ["Mesa 6", "redonda", "Salón", 3, 2],
    ["Mesa 7", "alta", "Terraza", 4, 1],
    ["Mesa 8", "alta", "Terraza", 4, 2],
  ].map(([name, shape, area, col, row]) => ({ id: randomUUID(), name, shape, area, col, row }));
  await apply("floor.save", {
    areas: [
      { name: "Salón", cells: cells(1, 3, 1, 2) },
      { name: "Terraza", cells: cells(4, 4, 1, 2) },
    ],
    tables: tables as Operations["floor.save"]["tables"],
  });

  const cash = await apply("cash.open", { opening_amount: 100_000 });

  async function account(
    name: string,
    table: number | null,
    lines: [product: string, quantity: number, state?: "ready" | "delivered"][],
  ) {
    const id = await apply("account.create", {
      name,
      mode: table === null ? "takeout" : "counter",
      table_id: table === null ? null : tables[table - 1].id,
    });
    for (const [product, quantity, state] of lines) {
      const item = await apply("item.add", {
        account_id: id,
        product_id: products[product],
        quantity,
        delivered: state === "delivered",
      });
      if (state === "ready") await apply("item.prepare", { account_item_id: item });
    }
    return id;
  }
  const charge = async (id: string, amount: number, method: "efectivo" | "nequi") =>
    apply("payment.create", {
      account_id: id,
      cash_register_id: cash,
      method,
      amount,
      received: method === "efectivo" ? Math.ceil(amount / 10_000) * 10_000 : amount,
    });

  await charge(
    await account("Venta directa", null, [
      ["Tinto", 2, "delivered"],
      ["Pandebono", 2, "delivered"],
    ]),
    11_000,
    "efectivo",
  );
  await charge(
    await account("Cuenta 1", 6, [
      ["Latte", 1, "delivered"],
      ["Torta de zanahoria", 1, "delivered"],
    ]),
    16_000,
    "nequi",
  );
  await account("Cuenta 1", 2, [
    ["Latte", 2, "delivered"],
    ["Croissant", 2, "delivered"],
  ]);
  await account("Cuenta 1", 3, [
    ["Huevos pericos", 2, "ready"],
    ["Jugo de mora", 2, "delivered"],
    ["Sándwich de pollo", 1],
  ]);
  await account("Luisa", 7, [["Capuchino", 1]]);
  await account("Andrés", 7, [["Tinto", 1, "delivered"]]);

  const date = (days: number) =>
    new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(
      Date.now() + days * 86_400_000,
    );
  for (const [customer_name, days, due_time, product, quantity] of [
    ["Marta Peña", 1, "09:00", "Torta de zanahoria", 2],
    ["Oficina Lumen", 2, "07:30", "Pandebono", 40],
  ] as const)
    await apply("order.create", {
      customer_name,
      due_date: date(days),
      due_time,
      products: [{ product_id: products[product], quantity }],
    });

  const stock: Record<string, string> = {};
  for (const [name, unit, quantity, cost] of [
    ["Café en grano", "kg", 5, 210_000],
    ["Leche", "l", 24, 96_000],
    ["Harina de trigo", "kg", 25, 82_000],
    ["Azúcar", "kg", 0, 0],
  ] as const) {
    stock[name] = await apply("inventory.item", { name, kind: "ingredient", unit });
    if (quantity)
      await apply("inventory.entry", {
        inventory_item_id: stock[name],
        type: "purchase",
        quantity,
        cost,
      });
  }
  await apply("inventory.adjust", {
    inventory_item_id: stock["Leche"],
    type: "loss",
    quantity: 2,
    reason: "Dos bolsas rotas",
  });

  await apply("expense.create", {
    amount: 18_000,
    description: "Domicilio de la leche",
    cash_register_id: cash,
  });
  await apply("expense.create", { amount: 64_000, description: "Gas de la cocina" });
  await apply("note.create", {
    name: "Apertura",
    text: "Encender la máquina 20 minutos antes y purgar los dos grupos.",
  });
  await apply("recipe.save", {
    name: "Latte",
    yield_quantity: 1,
    yield_unit: "unit",
    ingredients: [
      { name: "Café en grano", quantity: 18, unit: "g", inventory_item_id: stock["Café en grano"] },
      { name: "Leche", quantity: 220, unit: "ml", inventory_item_id: stock["Leche"] },
    ],
  });
}
