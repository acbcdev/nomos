import { expect, test } from "@playwright/test";

test("conserva un registro pendiente al recargar y reabrir sin conexión", async ({
  page,
  context,
}, testInfo) => {
  await page.goto("/viabilidad/local");
  await page.getByLabel("Etiqueta de prueba").fill("Copia local conservada");
  await page.getByRole("button", { name: "Guardar en este dispositivo" }).click();
  await expect(page.getByRole("status")).toContainText("Guardado en este dispositivo");
  await expect(page.getByText("1 operación pendiente")).toBeVisible();
  await expect(page.getByText("Disponible sin conexión")).toBeVisible();

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole("listitem")).toContainText("Copia local conservada");
  await page.close();
  const reopened = await context.newPage();
  await reopened.goto("/viabilidad/local");
  await expect(reopened.getByRole("listitem")).toContainText("Copia local conservada");
  await expect(reopened.getByText("1 operación pendiente")).toBeVisible();
  await expect(reopened.getByText("Disponible sin conexión")).toBeVisible();
  await reopened.screenshot({ path: testInfo.outputPath("local-offline.png"), fullPage: true });
});

test("un fallo de almacenamiento nunca confirma guardado y conserva el texto", async ({
  page,
}, testInfo) => {
  await page.addInitScript(`
    const originalAdd = IDBObjectStore.prototype.add
    let writes = 0
    IDBObjectStore.prototype.add = function (...args) {
      if (++writes === 2) throw new DOMException('Cuota de prueba agotada', 'QuotaExceededError')
      return originalAdd.apply(this, args)
    }
  `);
  await page.goto("/viabilidad/local");
  await page.getByLabel("Etiqueta de prueba").fill("Intento sin guardar");
  await page.getByRole("button", { name: "Guardar en este dispositivo" }).click();
  await expect(page.getByRole("alert")).toContainText("No se guardó");
  await expect(page.getByRole("status")).not.toContainText("Guardado en este dispositivo");
  await expect(page.getByLabel("Etiqueta de prueba")).toHaveValue("Intento sin guardar");
  await expect(page.getByText("0 operaciones pendientes")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("fallo-almacenamiento.png"), fullPage: true });
  await page.getByRole("button", { name: "Guardar en este dispositivo" }).click();
  await expect(page.getByRole("status")).toContainText("Guardado en este dispositivo");
  await page.reload();
  await expect(page.getByRole("listitem")).toHaveCount(1);
  await expect(page.getByRole("listitem")).toHaveText("Intento sin guardar");
  await expect(page.getByText("1 operación pendiente")).toBeVisible();
});
