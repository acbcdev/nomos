import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";

test("creates notes and versioned recipes without Pedidos, Gastos, or Inventory", async ({
  page,
}, testInfo) => {
  const email = `nomos-notes-${randomUUID()}@example.test`,
    password = `Local-${randomUUID()}!`;
  await page.goto("/configuracion");
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña").fill(password);
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await page.getByLabel("Nombre del negocio").fill("Notas independientes");
  await page.getByRole("button", { name: "Crear negocio" }).click();
  await page.getByLabel("Nombre", { exact: true }).fill("Notas independientes");
  await page.getByLabel("Moneda de operación").selectOption("USD");
  await page.getByLabel("Formato regional").selectOption("en-US");
  await page.getByRole("checkbox", { name: /^Pedidos/ }).uncheck();
  await page.getByRole("checkbox", { name: /^Notas/ }).check();
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText(/Configuración del negocio guardada/)).toBeVisible();
  await page.goto("/notas");
  await expect(page.getByRole("heading", { name: "Apunte general" })).toBeVisible();
  await page.getByLabel("Título").fill("Masa del día");
  await page.getByLabel("Contenido").fill("Dejar reposar 20 minutos");
  await page.getByRole("button", { name: "Guardar apunte" }).click();
  await expect(page.getByText("Apunte guardado.")).toBeVisible();
  await expect(page.getByText("Masa del día")).toBeVisible();
  await page.getByLabel("Nombre de la receta").fill("Masa base");
  await page.getByLabel("Descripción (opcional)").fill("Referencia sin producir");
  await page.getByLabel("Nombre, sin coincidencias automáticas").fill("Harina");
  await page.getByLabel("Cantidad", { exact: true }).fill("100");
  await page.getByLabel("Unidad", { exact: true }).fill("g");
  await page.getByRole("button", { name: "Guardar receta" }).click();
  await expect(page.getByText(/Receta guardada como referencia/)).toBeVisible();
  await expect(page.getByText("Masa base · v1")).toBeVisible();
  await expect(page.getByText(/Rendimiento no indicado/)).toBeVisible();
  await page.getByRole("button", { name: "Editar nueva versión" }).click();
  await page.getByLabel("Cantidad", { exact: true }).fill("120");
  await page.getByRole("button", { name: "Guardar receta" }).click();
  await expect(page.getByText("Masa base · v2")).toBeVisible();
  if (testInfo.project.name === "chromium")
    await page.screenshot({
      path: ".scratch/mvp-implementacion/evidence/20/notas-y-receta-versionada.png",
      fullPage: true,
    });
});
