import { expect, goOffline, reconnect, test } from "./fixtures/business";

test("guarda un gasto con comprobante sin conexión y lo abre cuando se envía", async ({
  page,
  business,
}) => {
  await business.apply("cash.open", { opening_amount: 50_000 });
  await business.enter(page);
  await page.goto("/gastos");
  await goOffline(page);
  await page.getByLabel("Importe (COP)").fill("18000");
  await page.getByRole("combobox", { name: "Concepto" }).fill("Hielo");
  await page.locator('input[type="file"]').setInputFiles("public/icon-192.png");
  await page.getByLabel("Pagado desde la caja abierta").check();
  await page.getByRole("button", { name: "Guardar gasto" }).click();
  await expect(page.getByRole("button", { name: /Hielo.*\$ 18.000/ })).toBeVisible();

  await page.reload();
  await expect(page.getByRole("button", { name: /Hielo.*\$ 18.000/ })).toBeVisible();
  await reconnect(page);
  await expect
    .poll(() => business.rows("expenses"))
    .toMatchObject([{ amount: 18_000, receipt_path: expect.any(String) }]);

  // The copy on this device goes once it is uploaded: this one comes from the server.
  await page.reload();
  await page.getByRole("button", { name: /Hielo.*\$ 18.000/ }).click();
  const downloaded = page.waitForResponse(/\/storage\/v1\/object\//);
  await page.getByRole("button", { name: "Abrir comprobante" }).click();
  expect((await downloaded).headers()["content-type"]).toBe("image/png");
});
