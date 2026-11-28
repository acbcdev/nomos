import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";

test("la prueba de sincronización se abre desde la muestra y explica su estado", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Abrir prueba de sincronización" }).click();
  await expect(page.getByRole("heading", { name: "Sincronización manual" })).toBeVisible();
  await expect(
    page.getByText("Prueba sintética de operaciones y archivos entre dispositivos."),
  ).toBeVisible();
});

test("reintenta envíos fallidos y recibe en consulta sin reemplazar datos locales", async ({
  browser,
}) => {
  const email = `sync-${randomUUID()}@example.test`;
  const password = "Prueba-local-123!";
  const first = await browser.newContext();
  const firstPage = await first.newPage();
  await firstPage.goto("/viabilidad/sync");
  await firstPage.getByLabel("Correo").fill(email);
  await firstPage.getByLabel("Contraseña").fill(password);
  await firstPage.getByRole("button", { name: "Crear cuenta de prueba" }).click();
  await expect(
    firstPage.getByRole("heading", { name: "Preparar el negocio sintético" }),
  ).toBeVisible();
  await firstPage.getByRole("button", { name: "Crear y autorizar este dispositivo" }).click();
  await expect(firstPage.getByRole("heading", { name: "Operaciones sintéticas" })).toBeVisible();

  await first.setOffline(true);
  await firstPage.getByLabel("Etiqueta de operación").fill("Operación de prueba");
  await firstPage.getByLabel("Archivo privado opcional").setInputFiles({
    name: "comprobante.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("contenido de prueba"),
  });
  await firstPage.getByRole("button", { name: "Guardar en este dispositivo" }).click();
  await expect(
    firstPage.getByText(
      "Operación guardada en este dispositivo. Sigue pendiente hasta que elijas sincronizar.",
    ),
  ).toBeVisible();
  await expect(firstPage.getByText("Pendiente", { exact: true })).toBeVisible();

  await first.setOffline(false);
  await expect(firstPage.getByText("Pendiente", { exact: true })).toBeVisible();
  let loseUploadResponse = true;
  await firstPage.route("**/storage/v1/object/business-files/**", async (route) => {
    if (loseUploadResponse) {
      loseUploadResponse = false;
      const response = await route.fetch();
      expect(response.status()).toBe(200);
      await route.abort();
      return;
    }
    await route.continue();
  });
  await firstPage.getByRole("button", { name: /Sincronizar ahora/ }).click();
  await expect(firstPage.getByText("Falló", { exact: true })).toBeVisible();
  await expect.poll(() => loseUploadResponse).toBe(false);
  await expect(
    firstPage.getByText("Sincronización terminada con 1 operación(es) pendientes de reintento."),
  ).toBeVisible();
  await firstPage.getByRole("button", { name: /Sincronizar ahora/ }).click();
  await expect(firstPage.getByText("Enviado", { exact: true })).toBeVisible();
  await firstPage.unroute("**/storage/v1/object/business-files/**");

  await first.setOffline(true);
  await firstPage.getByLabel("Etiqueta de operación").fill("Respuesta perdida tras guardar");
  await firstPage.getByRole("button", { name: "Guardar en este dispositivo" }).click();
  await expect(firstPage.getByText("Respuesta perdida tras guardar")).toBeVisible();
  await first.setOffline(false);
  let loseSendResponse = true;
  const sendRoute = "**/rest/v1/rpc/create_test_operation*";
  await firstPage.route(sendRoute, async (route) => {
    if (loseSendResponse) {
      loseSendResponse = false;
      const response = await route.fetch();
      expect(response.status()).toBe(200);
      await route.abort();
      return;
    }
    await route.continue();
  });
  await firstPage.getByRole("button", { name: /Sincronizar ahora/ }).click();
  await expect(firstPage.getByText("Falló", { exact: true })).toBeVisible();
  await expect.poll(() => loseSendResponse).toBe(false);
  await expect(
    firstPage.getByText("Sincronización terminada con 1 operación(es) pendientes de reintento."),
  ).toBeVisible();
  await expect(firstPage.getByText("Operación de prueba")).toBeVisible();
  const retryResponse = firstPage.waitForResponse((response) =>
    response.url().includes("/rpc/create_test_operation"),
  );
  await firstPage.getByRole("button", { name: /Sincronizar ahora/ }).click();
  const retriedOperation = await retryResponse;
  expect(retriedOperation.status()).toBe(200);
  await expect(firstPage.getByText("Enviado", { exact: true })).toHaveCount(2);
  await firstPage.unroute(sendRoute);

  const second = await browser.newContext();
  const secondPage = await second.newPage();
  await secondPage.goto("/viabilidad/sync");
  await secondPage.getByLabel("Correo").fill(email);
  await secondPage.getByLabel("Contraseña").fill(password);
  await secondPage.getByRole("button", { name: "Iniciar sesión" }).click();
  await expect(secondPage.getByRole("heading", { name: "Operaciones sintéticas" })).toBeVisible();
  await expect(secondPage.getByText("DISPOSITIVO SIN PREPARAR")).toBeVisible();
  await expect(secondPage.getByRole("button", { name: "Guardar en este dispositivo" })).toHaveCount(
    0,
  );
  await expect(secondPage.getByText("Operación de prueba")).toHaveCount(0);
  await secondPage.getByRole("button", { name: /Sincronizar ahora/ }).click();
  await expect(secondPage.getByText("Operación de prueba")).toBeVisible();
  await secondPage.getByRole("button", { name: "Preparar este dispositivo" }).click();
  await expect(secondPage.getByText("DISPOSITIVO PREPARADO", { exact: true })).toBeVisible();
  await second.setOffline(true);
  await secondPage.getByLabel("Etiqueta de operación").fill("Pendiente del segundo dispositivo");
  await secondPage.getByRole("button", { name: "Guardar en este dispositivo" }).click();
  await expect(secondPage.getByText("Pendiente del segundo dispositivo")).toBeVisible();
  await second.setOffline(false);
  let denyWriteOnce = true;
  await secondPage.route("**/rest/v1/business_members?**", async (route) => {
    if (denyWriteOnce) {
      denyWriteOnce = false;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ can_write: false }),
      });
      return;
    }
    await route.continue();
  });
  await secondPage.getByRole("button", { name: /Sincronizar ahora/ }).click();
  await expect(secondPage.getByText("Pendiente del segundo dispositivo")).toBeVisible();
  await expect(secondPage.getByText("Pendiente", { exact: true })).toBeVisible();
  expect(denyWriteOnce).toBe(false);

  let failReceive = true;
  const operationsRoute = /\/rest\/v1\/test_operations\?/;
  await secondPage.route(operationsRoute, async (route) => {
    if (failReceive) {
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ message: "injected receive failure", code: "TEST_FAILURE" }),
      });
      return;
    }
    await route.continue();
  });
  await secondPage.getByRole("button", { name: /Sincronizar ahora/ }).click();
  await expect(secondPage.getByRole("alert")).toContainText("injected receive failure");
  failReceive = false;
  await secondPage.unroute(operationsRoute);
  expect(failReceive).toBe(false);
  await expect(secondPage.getByText("Pendiente del segundo dispositivo")).toBeVisible();
  await expect(secondPage.getByText("Enviado", { exact: true })).toHaveCount(2);
  await secondPage.getByRole("button", { name: /Sincronizar ahora/ }).click();
  await expect(secondPage.getByText("Operación de prueba")).toBeVisible();
  await expect(secondPage.getByText("Pendiente del segundo dispositivo")).toBeVisible();
  await expect(secondPage.getByText("Enviado", { exact: true })).toHaveCount(3);
  await first.close();
  await second.close();
});
