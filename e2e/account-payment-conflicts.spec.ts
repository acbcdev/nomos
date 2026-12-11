import { devices, expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";

async function enterLocalPin(page: Page, email: string) {
  const setup = page.getByLabel(`PIN local de ${email}`);
  await setup.pressSequentially("042681");
  await expect(setup).toHaveValue("042681");
  await setup.press("Tab");
  await page.getByRole("button", { name: "Guardar PIN" }).click();
  await expect(
    page.getByText("PIN guardado solo en este celular. Se almacenó un verificador, no el PIN."),
  ).toBeVisible();
  const login = page.getByLabel("Entrar con PIN en este celular");
  await login.pressSequentially("042681");
  await expect(login).toHaveValue("042681");
  await login.press("Tab");
  await page.getByRole("button", { name: "Iniciar sesión local" }).click();
  await expect(page.getByText(`Sesión local: ${email}`)).toBeVisible();
}

test("reconciles two offline payments against one shared account", async ({
  browser,
}, testInfo) => {
  test.setTimeout(60_000);
  const device =
    testInfo.project.name === "chromium-mobile"
      ? devices["Pixel 7"]
      : testInfo.project.name === "webkit-mobile"
        ? devices["iPhone 17"]
        : {};
  const first = await browser.newContext(device);
  const firstPage = await first.newPage();
  const email = `nomos-payment-conflict-${randomUUID()}@example.test`;
  const password = `Local-${randomUUID()}!`;
  await firstPage.goto("/configuracion");
  await firstPage.getByLabel("Correo").fill(email);
  await firstPage.getByLabel("Contraseña").fill(password);
  await firstPage.getByRole("button", { name: "Crear cuenta" }).click();
  await firstPage.getByLabel("Nombre del negocio").fill("Cuenta compartida");
  await firstPage.getByRole("button", { name: "Crear negocio" }).click();
  await firstPage.getByLabel("Nombre", { exact: true }).fill("Cuenta compartida");
  await firstPage.getByLabel("Moneda de operación").selectOption("USD");
  await firstPage.getByLabel("Formato regional").selectOption("en-US");
  await firstPage.getByLabel("Forma de registrar el efectivo").selectOption("exact");
  await firstPage.getByRole("button", { name: "Guardar cambios" }).click();
  await firstPage.getByLabel("Producto").fill("Café");
  await firstPage.getByLabel("Precio de venta (USD)").fill("1.00");
  await firstPage.getByLabel("Cómo se vende").selectOption("quantity");
  await firstPage.getByRole("button", { name: "Guardar producto" }).click();
  await firstPage.goto("/configuracion#dispositivos");
  await firstPage.getByLabel("Nombre de este celular").fill("Simulador A");
  await firstPage.getByRole("button", { name: "Preparar turno en este celular" }).click();
  await expect(
    firstPage.getByText("Turno preparado. Se guardó la configuración recibida para este celular."),
  ).toBeVisible();
  await enterLocalPin(firstPage, email);

  const second = await browser.newContext(device);
  const secondPage = await second.newPage();
  await secondPage.goto("/configuracion#dispositivos");
  await secondPage.getByLabel("Correo").fill(email);
  await secondPage.getByLabel("Contraseña").fill(password);
  await secondPage.getByRole("button", { name: "Iniciar sesión" }).click();
  await secondPage.getByLabel("Nombre de este celular").fill("Simulador B");
  await secondPage.getByRole("button", { name: "Preparar turno en este celular" }).click();
  await expect(
    secondPage.getByText("Turno preparado. Se guardó la configuración recibida para este celular."),
  ).toBeVisible();
  await enterLocalPin(secondPage, email);

  await firstPage.goto("/ventas");
  const openingCash = firstPage.getByLabel("Fondo inicial (USD)");
  await openingCash.fill("0.00");
  await expect(openingCash).toHaveValue("0.00");
  await openingCash.press("Tab");
  await firstPage.getByRole("button", { name: "Abrir caja" }).click();
  await expect(
    firstPage.getByText(
      "Caja abierta para los celulares seleccionados. Cada uno sincroniza antes de operar sin conexión.",
    ),
  ).toBeVisible();
  await firstPage.getByLabel("Nombre de la cuenta").fill("Mesa 1 · Ana");
  await firstPage.getByRole("button", { name: "Abrir cuenta" }).click();
  await expect(firstPage.getByText("Cuenta abierta.")).toBeVisible();
  await firstPage.getByRole("button", { name: /^Café/ }).click();
  await firstPage.getByRole("button", { name: "Añadir producto" }).click();
  await secondPage.goto("/ventas");
  await secondPage.getByRole("button", { name: "Actualizar operaciones" }).click();
  await expect(secondPage.getByRole("button", { name: /Mesa 1 · Ana/ })).toBeVisible();
  await secondPage.getByRole("button", { name: /Mesa 1 · Ana/ }).click();
  await expect(secondPage.getByRole("button", { name: "Cobrar cuenta completa" })).toBeVisible();

  await second.setOffline(true);
  await expect(secondPage.getByText("Sin conexión · cambios locales")).toBeVisible();
  const secondPayment = secondPage.getByRole("button", { name: "Cobrar cuenta completa" });
  await expect(secondPayment).toBeEnabled();
  await secondPayment.click();
  await expect(
    secondPage.getByText(/Cobro guardado en este celular\. Pendiente de sincronizar/),
  ).toBeVisible();
  await firstPage.getByRole("button", { name: "Cobrar cuenta completa" }).click();
  await expect(firstPage.getByText("Cobro registrado en efectivo.")).toBeVisible();

  await second.setOffline(false);
  await secondPage.getByRole("button", { name: "Sincronizar ahora" }).click();
  await expect(
    secondPage.getByRole("heading", { name: "Conflictos de cobro por cuenta" }),
  ).toBeVisible();
  await secondPage
    .getByLabel(/Motivo de la conciliación/)
    .fill("Ambos celulares registraron un cobro físico");
  await secondPage.getByRole("button", { name: "Se recibió dos veces" }).click();
  await expect(
    secondPage.getByText("El segundo cobro físico quedó registrado como entrada de caja."),
  ).toBeVisible();
  await expect(secondPage.getByRole("heading", { name: "Esperado $2.00" })).toBeVisible();
  await secondPage.screenshot({
    path: `.scratch/mvp-implementacion/evidence/31/dos-cobros-fisicos-${testInfo.project.name}.png`,
    fullPage: true,
  });
  await first.close();
  await second.close();
});
