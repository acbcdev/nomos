import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";

test("expired synthetic authorization hides write controls and preserves pending data", async ({
  page,
}) => {
  await page.clock.install({ time: new Date() });
  await page.goto("/viabilidad/sync");
  await page.getByLabel("Correo").fill(`nomos-expiration-${randomUUID()}@example.test`);
  await page.getByLabel("Contraseña").fill("Local-expiration-123!");
  await page.getByRole("button", { name: "Crear cuenta de prueba" }).click();
  await page.getByRole("button", { name: "Crear y autorizar este dispositivo" }).click();
  await expect(page.getByText("Puede registrar")).toBeVisible();

  await page.context().setOffline(true);
  await page.getByLabel("Etiqueta de operación").fill("Pendiente antes de vencer");
  await page.getByRole("button", { name: "Guardar en este dispositivo" }).click();
  await expect(page.getByText("Pendiente antes de vencer")).toBeVisible();

  await page.clock.fastForward(31 * 60 * 1000);
  await expect(page.getByText("Autorización vencida · solo consulta")).toBeVisible();
  await expect(page.getByRole("button", { name: "Guardar en este dispositivo" })).toHaveCount(0);
  await expect(page.getByLabel("Etiqueta de operación")).toHaveCount(0);
  await expect(page.getByText("Pendiente antes de vencer")).toBeVisible();
  await expect(page.getByText("1 pendientes", { exact: true })).toBeVisible();
  await expect(page.getByText("Pendiente", { exact: true })).toBeVisible();
});
