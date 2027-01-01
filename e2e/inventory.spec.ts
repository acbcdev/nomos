import { expect, goOffline, reconnect, test } from "./fixtures/business";

test("registra una compra sin conexión, una merma y un conteo", async ({ page, business }) => {
  await business.apply("inventory.item", { name: "Leche", kind: "ingredient", unit: "l" });
  await business.enter(page);
  await page.goto("/inventario");
  const dialog = page.getByRole("dialog");

  await goOffline(page);
  await page.getByRole("button", { name: "Registrar entrada" }).click();
  await dialog.getByLabel("Artículo").selectOption({ label: "Leche · hay 0 l" });
  await dialog.getByLabel("Paquetes").fill("2");
  await dialog.getByLabel("Contenido de cada paquete").fill("6");
  await dialog.getByLabel("Costo total (opcional)").fill("48000");
  await dialog.getByRole("button", { name: "Guardar entrada" }).click();
  await expect(page.getByRole("button", { name: "Leche 12 l" })).toBeVisible();
  await reconnect(page);

  await page.getByRole("button", { name: "Ajustar" }).click();
  await dialog.getByLabel("Artículo").selectOption({ label: "Leche · hay 12 l" });
  await dialog.getByLabel("Cantidad").fill("1.5");
  await dialog.getByLabel("Motivo").fill("Bolsa rota");
  await dialog.getByRole("button", { name: "Registrar ajuste" }).click();
  await expect(page.getByRole("button", { name: "Leche 10,5 l" })).toBeVisible();

  await page.getByRole("button", { name: "Ajustar" }).click();
  await dialog.getByRole("button", { name: "Conteo físico" }).click();
  await dialog.getByLabel("Artículo").selectOption({ label: "Leche · hay 10,5 l" });
  await dialog.getByLabel("Cantidad que hay").fill("10");
  await dialog.getByRole("button", { name: "Registrar ajuste" }).click();
  await expect(page.getByRole("button", { name: "Leche 10 l" })).toBeVisible();

  await expect
    .poll(async () => (await business.rows("inventory_movements")).map(({ quantity }) => quantity))
    .toEqual(expect.arrayContaining([12, -1.5, -0.5]));
});
