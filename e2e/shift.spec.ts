import { randomUUID } from "node:crypto";
import { expect, goOffline, reconnect, test, type Business } from "./fixtures/business";

/** A café with two products and a table, ready to sell. */
async function stock({ apply }: Business) {
  const tinto = await apply("product.save", { name: "Tinto", price: 2500, sale_mode: "quantity" });
  await apply("product.save", { name: "Croissant", price: 5500, sale_mode: "quantity" });
  const table = randomUUID();
  await apply("floor.save", {
    areas: [{ name: "Salón", cells: [{ col: 1, row: 1 }] }],
    tables: [{ id: table, name: "Mesa 1", shape: "redonda", area: "Salón", col: 1, row: 1 }],
  });
  return { tinto, table };
}

test("un turno: abrir caja, atender una mesa, cobrar con cambio y cerrar", async ({
  page,
  business,
}) => {
  await stock(business);
  await business.enter(page);
  await page.goto("/ventas");
  await page.getByLabel("Fondo inicial (COP)").fill("50000");
  await page.getByRole("button", { name: "Abrir caja" }).click();

  await page.getByRole("button", { name: /^Mesa 1, disponible/ }).click();
  await page.getByRole("button", { name: "Agregar Tinto" }).click();
  await page.getByRole("button", { name: "Agregar Croissant" }).click();
  await page.getByRole("button", { name: "Abrir cuenta con 2 · $ 8.000" }).click();
  await page.getByRole("button", { name: "Entregar 2 y cobrar $ 8.000" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "$ 10.000" }).click();
  await dialog.getByRole("button", { name: "Cobrar · cambio $ 2.000" }).click();
  await expect(page.getByRole("button", { name: "Mesa 1, disponible, 0 cuentas" })).toBeVisible();
  await reconnect(page);

  await page.getByRole("button", { name: "Caja · $ 58.000" }).click();
  await dialog.getByRole("button", { name: "Cerrar caja" }).click();
  await dialog.getByLabel("Efectivo contado (COP)").fill("57000");
  await expect(dialog.getByText("Faltan $ 1.000")).toBeVisible();
  await dialog.getByRole("button", { name: "Cerrar caja" }).click();
  await expect(page.getByText(/^Caja cerrada. Diferencia/)).toBeVisible();
  await expect
    .poll(() => business.rows("cash_registers"))
    .toMatchObject([{ counted_amount: 57_000 }]);
});

test("vende sin conexión, reabre la app y envía la venta una sola vez", async ({
  page,
  business,
}) => {
  await stock(business);
  await business.apply("cash.open", { opening_amount: 50_000 });
  await business.enter(page);
  await page.goto("/ventas");
  await goOffline(page);

  await page.getByRole("button", { name: "Venta directa" }).click();
  await page.getByRole("button", { name: "Agregar Tinto" }).click();
  await page.getByRole("button", { name: "Agregar Tinto" }).click();
  await page.getByRole("button", { name: /^Cobrar 2/ }).click();
  const charge = page.getByRole("dialog", { name: "Cobrar venta directa" });
  await charge.getByRole("button", { name: "$ 10.000" }).click();
  await charge.getByRole("button", { name: /^Cobrar/ }).click();
  await expect(page.getByRole("button", { name: "Caja · $ 55.000" })).toBeVisible();

  await page.reload();
  await expect(page.getByRole("button", { name: "Caja · $ 55.000" })).toBeVisible();
  expect(await business.rows("payments")).toHaveLength(0);
  await reconnect(page);
  await expect(page.getByRole("button", { name: "Caja · $ 55.000" })).toBeVisible();
  await expect
    .poll(() => business.rows("payments"))
    .toMatchObject([{ amount: 5000, received: 10_000 }]);
});

test("dos celulares cobran la misma cuenta sin conexión: un cobro queda por revisar", async ({
  page,
  browser,
  business,
}) => {
  const { tinto, table } = await stock(business);
  await business.apply("cash.open", { opening_amount: 50_000 });
  const account = await business.apply("account.create", {
    name: "Luis",
    mode: "counter",
    table_id: table,
  });
  await business.apply("item.add", {
    account_id: account,
    product_id: tinto,
    quantity: 2,
    delivered: true,
  });
  const other = await (await browser.newContext()).newPage();
  for (const phone of [page, other]) {
    await business.enter(phone);
    await phone.goto("/ventas");
    await goOffline(phone);
    await phone.getByRole("button", { name: /^Cobrar \$ 5.000/ }).click();
    const charge = phone.getByRole("dialog");
    await charge.getByRole("button", { name: "Exacto" }).click();
    await charge.getByRole("button", { name: /^Cobrar/ }).click();
    await expect(phone.getByRole("button", { name: "Caja · $ 55.000" })).toBeVisible();
  }
  await reconnect(page);
  await reconnect(other);
  await expect.poll(() => business.rows("payments")).toHaveLength(2);
  await other.goto("/");
  await other.getByRole("button", { name: "Revisar" }).click();
  const review = other.getByRole("region", { name: "Caso por revisar" });
  await review.getByLabel(/Fue un cobro repetido/).check();
  await review.getByLabel(/Motivo/).fill("Ana y Beto cobraron a la vez");
  await review.getByRole("button", { name: /^(Resolver|Guardar|Registrar)/ }).click();
  await expect(review).toBeHidden();
  await expect(
    other.getByRole("region", { name: "Cuenta del turno" }).getByText("$ 55.000"),
  ).toBeVisible();
  await other.context().close();
});
