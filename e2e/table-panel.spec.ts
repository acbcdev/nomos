import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";

test("anota, renombra, divide y cobra desde el panel de la mesa", async ({ page }) => {
  test.slow();
  const email = `nomos-panel-${randomUUID()}@example.test`;
  const password = `Local-${randomUUID()}!`;

  await page.goto("/configuracion");
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña").fill(password);
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await page.getByLabel("Nombre del negocio").fill("Panadería de mesas");
  await page.getByRole("button", { name: "Crear negocio" }).click();
  await page.getByLabel("Nombre", { exact: true }).fill("Panadería de mesas");
  await page.getByLabel("Moneda de operación").selectOption("USD");
  await page.getByLabel("Formato regional").selectOption("en-US");
  await page.getByLabel("Forma de registrar el efectivo").selectOption("exact");
  await page.getByRole("checkbox", { name: /^Mesas/ }).check();
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await page.getByLabel("Producto", { exact: true }).fill("Rollo de canela");
  await page.getByLabel("Precio de venta (USD)").fill("3.33");
  await page.getByLabel("Cómo se vende").selectOption("quantity");
  await page.getByRole("button", { name: "Guardar producto" }).click();

  await page.goto("/configuracion#dispositivos");
  await page.getByLabel("Nombre de este celular").fill("Simulador de mesas");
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
  await page.getByLabel("Nueva mesa").fill("Mesa 1");
  await page.getByRole("button", { name: "Crear mesa" }).click();
  await expect(page.getByText("Mesa 1 creada. Puedes abrir varias cuentas en ella.")).toBeVisible();
  await page.getByLabel("Nombre de la cuenta").fill("Ana");
  await page.getByRole("button", { name: "Abrir cuenta" }).click();
  await page.getByLabel("Nombre de la cuenta").fill("Luis");
  await page.getByRole("button", { name: "Abrir cuenta" }).click();
  const floor = page.getByRole("region", { name: "Atención por mesa" });
  const accounts = floor.getByRole("group", { name: "Cuentas" });
  await floor.getByRole("button", { name: /^Mesa 1,/ }).click();
  await accounts.getByRole("button", { name: /^Ana/ }).click();
  for (let unit = 0; unit < 4; unit++)
    await floor.getByRole("button", { name: "Agregar Rollo de canela" }).click();
  await floor.getByRole("button", { name: "Agregar 4 · $13.32" }).click();
  await expect(accounts.getByRole("button", { name: /^Ana/ })).toContainText("$13.32");

  await accounts.getByRole("button", { name: /^Ana/ }).click();
  const name = floor.getByRole("textbox", { name: "Nombre de la cuenta" });
  await name.fill("Andrea");
  await name.press("Enter");
  await expect(accounts.getByRole("button", { name: /^Andrea/ })).toBeVisible();

  await floor.getByRole("button", { name: "Dividir" }).click();
  await floor.getByRole("button", { name: "Luis", exact: true }).click();
  await floor.getByRole("button", { name: "Pasar 2 · $6.66" }).click();
  await expect(accounts.getByRole("button", { name: /^Luis/ })).toContainText("$6.66");
  await expect(accounts.getByRole("button", { name: /^Andrea/ })).toContainText("$6.66");

  await page.context().setOffline(true);
  await expect(page.getByText("Sin conexión · cambios locales")).toBeVisible();
  await floor.getByRole("button", { name: "Dividir" }).click();
  await floor.getByRole("button", { name: "Pasar 1 · $3.33" }).click();
  await expect(accounts.getByRole("button", { name: /^Cuenta 1/ })).toContainText("$3.33");
  await expect(accounts.getByRole("button", { name: /^Andrea/ })).toContainText("$3.33");
  await accounts.getByRole("button", { name: /^Andrea/ }).click();
  await name.fill("Andrea R");
  await name.press("Enter");
  await expect(accounts.getByRole("button", { name: /^Andrea R/ })).toBeVisible();

  await page.context().setOffline(false);
  await page.getByRole("button", { name: "Sincronizar ahora" }).click();
  await expect(page.getByText("Sincronización manual terminada.")).toBeVisible();
  await expect(accounts.getByRole("button", { name: /^Andrea R/ })).toContainText("$3.33");
  await expect(accounts.getByRole("button", { name: /^Cuenta 1/ })).toContainText("$3.33");
  await expect(accounts.getByRole("button", { name: /^Luis/ })).toContainText("$6.66");

  await accounts.getByRole("button", { name: /^Luis/ }).click();
  const charge = floor.getByRole("button", { name: "Cobrar $6.66" });
  await expect(charge).toBeDisabled();
  await floor.getByRole("button", { name: /En la cuenta/ }).click();
  await floor.getByRole("button", { name: "Listas 2" }).click();
  await floor.getByRole("button", { name: "Entregar 2" }).click();
  await charge.click();
  await floor.getByRole("button", { name: "Cobrar cuenta completa" }).click();
  await expect(accounts.getByRole("button", { name: /^Luis/ })).toHaveCount(0);
});
