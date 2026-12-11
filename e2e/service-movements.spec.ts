import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";

test("prepares and delivers partial quantities online and offline", async ({ page }, testInfo) => {
  const email = `nomos-service-${randomUUID()}@example.test`;
  const password = `Local-${randomUUID()}!`;

  await page.goto("/configuracion");
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña").fill(password);
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await page.getByLabel("Nombre del negocio").fill("Preparación parcial");
  await page.getByRole("button", { name: "Crear negocio" }).click();
  await page.getByLabel("Nombre", { exact: true }).fill("Preparación parcial");
  await page.getByLabel("Moneda de operación").selectOption("USD");
  await page.getByLabel("Formato regional").selectOption("en-US");
  await page.getByLabel("Forma de registrar el efectivo").selectOption("exact");
  await page.getByLabel("Cobro en mostrador").selectOption("after_service");
  await page.getByLabel("Cobro para llevar").selectOption("before_service");
  await page.getByLabel("Seguimiento en mostrador").selectOption("true");
  await page.getByLabel("Seguimiento para llevar").selectOption("true");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await page.getByLabel("Producto").fill("Pan");
  await page.getByLabel("Precio de venta (USD)").fill("1.25");
  await page.getByLabel("Cómo se vende").selectOption("quantity");
  await page.getByRole("button", { name: "Guardar producto" }).click();

  await page.goto("/configuracion#dispositivos");
  await page.getByLabel("Nombre de este celular").fill("Simulador de preparación");
  await page.getByRole("button", { name: "Preparar turno en este celular" }).click();
  const setupPin = page.getByLabel(`PIN local de ${email}`);
  await setupPin.pressSequentially("042681");
  await expect(setupPin).toHaveValue("042681");
  await setupPin.press("Tab");
  await expect(setupPin).toHaveValue("042681");
  await page.getByRole("button", { name: "Guardar PIN" }).click();
  const loginPin = page.getByLabel("Entrar con PIN en este celular");
  await loginPin.pressSequentially("042681");
  await expect(loginPin).toHaveValue("042681");
  await loginPin.press("Tab");
  await expect(loginPin).toHaveValue("042681");
  await page.getByRole("button", { name: "Iniciar sesión local" }).click();
  await expect(page.getByText(`Sesión local: ${email}`)).toBeVisible();
  await page.goto("/ventas");
  const openingCash = page.getByLabel("Fondo inicial (USD)");
  await openingCash.fill("20.00");
  await expect(openingCash).toHaveValue("20.00");
  await openingCash.press("Tab");
  await page.getByRole("button", { name: "Abrir caja" }).click();
  await page.getByLabel("Nombre de la cuenta").fill("Ana");
  await page.getByRole("button", { name: "Abrir cuenta" }).click();
  await page.getByRole("button", { name: /^Pan/ }).click();
  await page.getByLabel("Cantidad de Pan").fill("3");
  await page.getByLabel("Estado del producto").selectOption("pending");
  await page.getByRole("button", { name: "Añadir producto" }).click();

  const movementQuantity = page.getByLabel("Cantidad del movimiento");
  await movementQuantity.fill("2");
  await expect(movementQuantity).toHaveValue("2");
  await movementQuantity.press("Tab");
  await page.getByRole("button", { name: "Marcar listas" }).click();
  await expect(page.getByText("Pendientes 1 · Listas 2 · Entregadas 0")).toBeVisible();
  await movementQuantity.fill("1");
  await expect(movementQuantity).toHaveValue("1");
  await movementQuantity.press("Tab");
  await page.getByRole("button", { name: "Marcar entregadas" }).click();
  await expect(page.getByText("Pendientes 1 · Listas 1 · Entregadas 1")).toBeVisible();

  await page.context().setOffline(true);
  await expect(page.getByText("Sin conexión · cambios locales")).toBeVisible();
  await movementQuantity.fill("1");
  await expect(movementQuantity).toHaveValue("1");
  await movementQuantity.press("Tab");
  await page.getByRole("button", { name: "Marcar listas" }).click();
  await page.getByRole("button", { name: "Marcar entregadas" }).click();
  await expect(page.getByText("Pendientes 0 · Listas 1 · Entregadas 2")).toBeVisible();
  await expect(page.getByText("2 operaciones pendientes de sincronizar")).toBeVisible();
  await expect(page.getByText(/Pendiente de comunicar/)).toBeVisible();
  await page.context().setOffline(false);
  await page.getByRole("button", { name: "Sincronizar ahora" }).click();
  await expect(
    page.getByText(
      "Sincronización manual terminada. Las operaciones enviadas conservan sus identificadores para reintentos seguros.",
    ),
  ).toBeVisible();
  await expect(page.getByText("Pendientes 0 · Listas 1 · Entregadas 2")).toBeVisible();
  if (testInfo.project.name === "chromium")
    await page.screenshot({
      path: ".scratch/mvp-implementacion/evidence/15/preparacion-entregas-parciales-simulador.png",
      fullPage: true,
    });

  await page.getByLabel("Nombre de la cuenta").fill("Pedido para llevar");
  await page.getByLabel("Tipo de atención").selectOption("takeout");
  await page.getByRole("button", { name: "Abrir cuenta" }).click();
  await page.getByRole("button", { name: /^Pan/ }).click();
  await page.getByLabel("Cantidad de Pan").fill("1");
  await expect(page.getByLabel("Estado del producto")).toHaveValue("pending");
  await page.getByRole("button", { name: "Añadir producto" }).click();
  await expect(page.getByText("Preparación de esta cuenta")).toBeVisible();
  await expect(page.getByRole("button", { name: "Marcar entregadas" })).toBeDisabled();
  await page.getByRole("button", { name: "Cobrar cuenta completa" }).click();
  await expect(page.getByText("Cobro registrado en efectivo.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Marcar listas" })).toBeEnabled();
  await page.getByRole("button", { name: "Marcar listas" }).click();
  await expect(page.getByRole("button", { name: "Marcar entregadas" })).toBeEnabled();
  await page.getByRole("button", { name: "Marcar entregadas" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Pan · Entregado" })).toBeVisible();
  await page.screenshot({
    path: `.scratch/mvp-implementacion/evidence/31/cobro-antes-entrega-${testInfo.project.name}.png`,
    fullPage: true,
  });
});

test("sells takeout without a preparation queue when tracking is disabled", async ({
  page,
}, testInfo) => {
  const email = `nomos-no-tracking-${randomUUID()}@example.test`,
    password = `Local-${randomUUID()}!`;
  await page.goto("/configuracion");
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña").fill(password);
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await page.getByLabel("Nombre del negocio").fill("Venta sin seguimiento");
  await page.getByRole("button", { name: "Crear negocio" }).click();
  await page.getByLabel("Nombre", { exact: true }).fill("Venta sin seguimiento");
  await page.getByLabel("Moneda de operación").selectOption("USD");
  await page.getByLabel("Formato regional").selectOption("en-US");
  await page.getByLabel("Forma de registrar el efectivo").selectOption("exact");
  await page.getByLabel("Cobro para llevar").selectOption("after_service");
  await page.getByLabel("Seguimiento para llevar").selectOption("false");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(
    page.getByText(
      "Configuración del negocio guardada. Los celulares deben sincronizar antes de operar con las reglas nuevas.",
    ),
  ).toBeVisible();
  await page.getByLabel("Producto").fill("Pan");
  await page.getByLabel("Precio de venta (USD)").fill("1.25");
  await page.getByLabel("Cómo se vende").selectOption("quantity");
  await page.getByRole("button", { name: "Guardar producto" }).click();

  await page.goto("/configuracion#dispositivos");
  await page.getByLabel("Nombre de este celular").fill("Simulador sin seguimiento");
  await page.getByRole("button", { name: "Preparar turno en este celular" }).click();
  const setupPin = page.getByLabel(`PIN local de ${email}`);
  await setupPin.pressSequentially("042681");
  await expect(setupPin).toHaveValue("042681");
  await setupPin.press("Tab");
  await page.getByRole("button", { name: "Guardar PIN" }).click();
  const loginPin = page.getByLabel("Entrar con PIN en este celular");
  await loginPin.pressSequentially("042681");
  await expect(loginPin).toHaveValue("042681");
  await loginPin.press("Tab");
  await page.getByRole("button", { name: "Iniciar sesión local" }).click();
  await expect(page.getByText(`Sesión local: ${email}`)).toBeVisible();

  await page.goto("/ventas");
  const openingCash = page.getByLabel("Fondo inicial (USD)");
  await openingCash.fill("20.00");
  await expect(openingCash).toHaveValue("20.00");
  await openingCash.press("Tab");
  await page.getByRole("button", { name: "Abrir caja" }).click();
  await page.getByLabel("Nombre de la cuenta").fill("Para llevar");
  await page.getByLabel("Tipo de atención").selectOption("takeout");
  await page.getByRole("button", { name: "Abrir cuenta" }).click();
  await page.getByRole("button", { name: /^Pan/ }).click();
  await expect(page.getByLabel("Estado del producto")).toHaveValue("delivered");
  await expect(page.getByText("Preparación de esta cuenta")).toHaveCount(0);
  await page.getByRole("button", { name: "Añadir producto" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Pan · Entregado" })).toBeVisible();
  await expect(page.getByText("Preparación de esta cuenta")).toHaveCount(0);
  await page.getByRole("button", { name: "Cobrar cuenta completa" }).click();
  await expect(page.getByText("Cobro registrado en efectivo.")).toBeVisible();
  await page.screenshot({
    path: `.scratch/mvp-implementacion/evidence/31/venta-sin-seguimiento-${testInfo.project.name}.png`,
    fullPage: true,
  });
});
