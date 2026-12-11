import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";

test("abre varias cuentas en una mesa y sincroniza una separación offline", async ({
  page,
}, testInfo) => {
  const email = `nomos-tables-${randomUUID()}@example.test`;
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
  await page.getByLabel("Producto").fill("Rollo de canela");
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
  const tableViews = page.getByRole("region", { name: "Atención por mesa" });
  await expect(tableViews.getByRole("tab", { name: "Plano" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await tableViews.getByRole("tab", { name: "Ronda" }).click();
  await expect(tableViews.getByRole("button", { name: "Atender cuenta de Ana" })).toBeVisible();
  await tableViews.getByRole("tab", { name: "Foco" }).click();
  await expect(tableViews.getByRole("combobox", { name: "Mesa en foco" })).toHaveValue(/.+/);
  await expect(tableViews.getByRole("heading", { name: "Mesa 1" })).toBeVisible();
  await tableViews.getByRole("button", { name: "Atender cuenta de Ana" }).click();
  await expect(page.getByRole("region", { name: "Cuenta seleccionada" })).toBeFocused();
  await page.getByRole("button", { name: /Rollo de canela/ }).click();
  await page.getByLabel("Cantidad de Rollo de canela").fill("3");
  await page.getByRole("button", { name: "Añadir producto" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Rollo de canela" })).toContainText(
    "$9.99",
  );
  await page.getByRole("button", { name: "Separar" }).click();
  await page.getByLabel("Cuenta de destino").selectOption({ label: "Luis" });
  await page.getByLabel("Cantidad a trasladar").fill("1");
  await page.getByRole("button", { name: "Trasladar producto" }).click();
  await expect(page.getByRole("button", { name: /Ana · Mesa 1 · \$6\.66/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Luis · Mesa 1 · \$3\.33/ })).toBeVisible();

  await page.getByRole("button", { name: /Ana · Mesa 1/ }).click();
  await page.getByRole("button", { name: "Separar" }).click();
  await page.getByLabel("Cuenta de destino").selectOption({ label: "Luis" });
  await page.getByLabel("Cantidad a trasladar").fill("2");
  await page.context().setOffline(true);
  await expect(page.getByText("Sin conexión · cambios locales")).toBeVisible();
  await page.getByRole("button", { name: "Trasladar producto" }).click();
  await expect(page.getByText(/Ana → Luis · \$6\.66 · Pendiente de sincronizar/)).toBeVisible();
  await expect(page.getByText("1 operación pendiente de sincronizar")).toBeVisible();

  await page.context().setOffline(false);
  await page.getByRole("button", { name: "Sincronizar ahora" }).click();
  await expect(
    page.getByText(
      "Sincronización manual terminada. Las operaciones enviadas conservan sus identificadores para reintentos seguros.",
    ),
  ).toBeVisible();
  await expect(page.getByText(/Ana → Luis · \$6\.66 · Registrado/)).toBeVisible();
  if (testInfo.project.name === "chromium")
    await page.screenshot({
      path: ".scratch/mvp-implementacion/evidence/14/separacion-de-cuentas-simulador.png",
      fullPage: true,
    });

  await page.getByLabel("Nombre de la cuenta").fill("Ana");
  await page.getByRole("button", { name: /Ana · Mesa 1 · \$0\.00/ }).click();
  await page.getByLabel("Motivo de cancelación sin cobro").fill("La cuenta se reunió con Luis");
  await page.getByRole("button", { name: "Cancelar cuenta sin cobro" }).click();
  await page.getByRole("button", { name: /Luis · Mesa 1 · \$9\.99/ }).click();
  await page.getByRole("button", { name: "Cobrar cuenta completa" }).click();
  await expect(page.getByText(/Recibido \$9\.99 · Cambio \$0\.00/)).toBeVisible();
  await page.getByRole("button", { name: "Liberar mesa" }).click();
  await expect(page.getByText("Mesa 1 liberada.")).toBeVisible();
});
