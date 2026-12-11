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

test("pone una cuenta posterior a la revocación en Por revisar", async ({ browser }, testInfo) => {
  test.setTimeout(120_000);
  const deviceProfile =
    testInfo.project.name === "chromium-mobile"
      ? devices["Pixel 7"]
      : testInfo.project.name === "webkit-mobile"
        ? devices["iPhone 17"]
        : {};
  const first = await browser.newContext(deviceProfile);
  const firstPage = await first.newPage();
  const email = `nomos-unverified-${randomUUID()}@example.test`;
  const password = `Local-${randomUUID()}!`;

  await firstPage.goto("/configuracion");
  await firstPage.getByLabel("Correo").fill(email);
  await firstPage.getByLabel("Contraseña").fill(password);
  await firstPage.getByRole("button", { name: "Crear cuenta" }).click();
  await firstPage.getByLabel("Nombre del negocio").fill("Café Recuperación");
  await firstPage.getByRole("button", { name: "Crear negocio" }).click();
  await firstPage.getByLabel("Producto").fill("Café");
  await firstPage.getByLabel("Precio de venta (COP)").fill("4000");
  await firstPage.getByRole("button", { name: "Guardar producto" }).click();

  await firstPage.goto("/configuracion#dispositivos");
  await firstPage.getByLabel("Nombre de este celular").fill("Caja principal");
  await firstPage.getByRole("button", { name: "Preparar turno en este celular" }).click();
  await expect(firstPage.getByText("Turno preparado.")).toBeVisible();
  await enterLocalPin(firstPage, email);

  const second = await browser.newContext(deviceProfile);
  const secondPage = await second.newPage();
  await secondPage.goto("/configuracion#dispositivos");
  await secondPage.getByLabel("Correo").fill(email);
  await secondPage.getByLabel("Contraseña").fill(password);
  await secondPage.getByRole("button", { name: "Iniciar sesión" }).click();
  await secondPage.getByLabel("Nombre de este celular").fill("Caja auxiliar");
  await secondPage.getByRole("button", { name: "Preparar turno en este celular" }).click();
  await expect(secondPage.getByText("Turno preparado.")).toBeVisible();
  await enterLocalPin(secondPage, email);

  await firstPage.goto("/ventas");
  await firstPage.getByLabel("Fondo inicial (COP)").fill("5000");
  await firstPage.getByRole("button", { name: "Abrir caja" }).click();
  await expect(firstPage.getByRole("heading", { name: /Esperado/ })).toBeVisible();
  await secondPage.goto("/ventas");
  await secondPage.evaluate(() => navigator.serviceWorker.ready);
  await second.setOffline(true);

  await firstPage.goto("/configuracion#dispositivos");
  const device = firstPage
    .locator(".registered-devices article")
    .filter({ hasText: "Caja auxiliar" });
  await device.getByRole("button", { name: "Revocar" }).click();
  await expect(
    firstPage.getByText("Revocación registrada. El celular la conocerá al reconectar."),
  ).toBeVisible();

  await secondPage.getByLabel("Nombre de la cuenta").fill("Cuenta posterior a revocación");
  await secondPage.getByRole("button", { name: "Abrir cuenta" }).click();
  await expect(
    secondPage.getByRole("button", { name: "Cuenta posterior a revocación" }),
  ).toBeVisible();
  await second.setOffline(false);
  await secondPage.reload();
  await secondPage
    .getByRole("button", { name: /Sincronizar ahora|Actualizar operaciones/ })
    .click();
  await expect(
    secondPage.getByText(
      "Sincronización manual terminada. Las operaciones enviadas conservan sus identificadores para reintentos seguros.",
    ),
  ).toBeVisible();

  await firstPage.goto("/ventas");
  await firstPage.getByRole("button", { name: "Actualizar operaciones" }).click();
  const review = firstPage
    .locator("section")
    .filter({ has: firstPage.getByRole("heading", { name: "Por revisar" }) });
  const operation = review.locator("article").filter({ hasText: "Cuenta posterior a revocación" });
  await expect(operation).toBeVisible();
  await expect(operation).toContainText("account");
  await expect(operation).toContainText("pendiente");
  const reason = operation.getByLabel("Motivo");
  await reason.pressSequentially("La persona confirmó que creó la cuenta después de la revocación");
  await expect(reason).toHaveValue(
    "La persona confirmó que creó la cuenta después de la revocación",
  );
  await reason.press("Tab");
  await operation.getByRole("button", { name: "Aceptar para sincronizar" }).click();
  await expect(
    firstPage.getByText(
      "Operación aceptada; el celular original debe sincronizarla para aplicarla.",
    ),
  ).toBeVisible();
  await firstPage.screenshot({
    path: `.scratch/mvp-implementacion/evidence/31/operacion-revocada-aceptada-${testInfo.project.name}.png`,
    fullPage: true,
  });
  if (testInfo.project.name === "chromium") {
    await firstPage.screenshot({
      path: ".scratch/mvp-implementacion/evidence/12/operacion-revocada-aceptada.png",
      fullPage: true,
    });
  }

  await first.close();
  await second.close();
});
