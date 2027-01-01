import { expect, goOffline, reconnect, test } from "./fixtures/business";

test("toma un encargo con anticipo sin conexión y lo entrega cobrando el saldo", async ({
  page,
  business,
}) => {
  await business.apply("product.save", { name: "Torta", price: 40_000, sale_mode: "quantity" });
  await business.apply("cash.open", { opening_amount: 0 });
  await business.enter(page);
  await page.goto("/encargos");
  await goOffline(page);
  await page.getByRole("button", { name: "Nuevo encargo" }).click();
  await page.getByRole("button", { name: "Todos" }).click();
  await page.getByRole("button", { name: /^Agregar Torta/ }).click();
  await page.getByLabel("Nombre").fill("Marta");
  await page.getByRole("button", { name: "Mañana" }).click();
  await page.getByLabel("Hora de entrega").fill("09:00");
  await page.getByRole("button", { name: "Mitad" }).click();
  await page.getByRole("button", { name: "Guardar encargo" }).click();

  await page.getByRole("button", { name: /Marta.*Saldo \$ 20.000/ }).click();
  await reconnect(page);
  await page.getByRole("button", { name: "Entregar y cobrar $ 20.000" }).click();
  const charge = page.getByRole("dialog", { name: "Marta · saldo" });
  await charge.getByRole("button", { name: "Exacto" }).click();
  await charge.getByRole("button", { name: /^(Entregar|Cobrar)/ }).click();
  await expect(page.getByRole("dialog", { name: "Recibo E-001" })).toBeVisible();
  await expect
    .poll(() => business.rows("payments"))
    .toMatchObject([{ amount: 20_000 }, { amount: 20_000 }]);
});
