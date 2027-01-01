import { randomUUID } from "node:crypto";
import { expect, signIn, test } from "./fixtures/business";

test("de un correo nuevo a la primera venta cobrada", async ({ page }) => {
  await signIn(page, `${randomUUID()}@nomos.test`);
  await page.getByLabel("Nombre del negocio").fill("Café Laurel");
  await page.getByLabel("Tu nombre").fill("Ana");
  await page.getByRole("button", { name: "Crear negocio" }).click();

  const main = page.getByRole("main");
  await main.getByLabel("Producto").fill("Tinto");
  await main.getByLabel("Precio").fill("2500");
  await main.getByRole("button", { name: "Agregar", exact: true }).click();
  await main.getByRole("button", { name: /^Caja Cerrada/ }).click();
  await main.getByRole("button", { name: "$ 50.000" }).click();
  await main.getByRole("button", { name: /^Abrir caja/ }).click();

  await main.getByRole("button", { name: "Venta directa" }).click();
  await page.getByRole("button", { name: /Tinto/ }).first().click();
  await page.getByRole("button", { name: /^Cobrar/ }).click();
  const charge = page.getByRole("dialog", { name: "Cobrar venta directa" });
  await charge.getByRole("button", { name: "Exacto" }).click();
  await charge.getByRole("button", { name: /^Cobrar/ }).click();
  await expect(page.getByText("1 ticket · $ 2.500")).toBeVisible();
});
