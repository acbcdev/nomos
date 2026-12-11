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

test("concilia reembolsos offline y deja incompleto el cierre por celular perdido", async ({
  browser,
}, testInfo) => {
  test.setTimeout(120_000);
  const device =
    testInfo.project.name === "chromium-mobile"
      ? devices["Pixel 7"]
      : testInfo.project.name === "webkit-mobile"
        ? devices["iPhone 17"]
        : {};
  const first = await browser.newContext(device);
  const firstPage = await first.newPage();
  const email = `nomos-refund-review-${randomUUID()}@example.test`;
  const password = `Local-${randomUUID()}!`;
  await firstPage.goto("/configuracion");
  await firstPage.getByLabel("Correo").fill(email);
  await firstPage.getByLabel("Contraseña").fill(password);
  await firstPage.getByRole("button", { name: "Crear cuenta" }).click();
  await firstPage.getByLabel("Nombre del negocio").fill("Café Revisión");
  await firstPage.getByRole("button", { name: "Crear negocio" }).click();
  await firstPage.getByLabel("Reembolsos").selectOption("total_and_items");
  await firstPage.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(firstPage.getByText(/Configuración del negocio guardada/)).toBeVisible();
  await firstPage.getByLabel("Producto").fill("Café filtrado");
  await firstPage.getByLabel("Precio de venta (COP)").fill("5000");
  await firstPage.getByLabel("Cómo se vende").selectOption("quantity");
  await firstPage.getByRole("button", { name: "Guardar producto" }).click();

  await firstPage.goto("/configuracion#dispositivos");
  await firstPage.getByLabel("Nombre de este celular").fill("Mostrador A");
  await firstPage.getByRole("button", { name: "Preparar turno en este celular" }).click();
  await expect(firstPage.getByText("Turno preparado.")).toBeVisible();
  await enterLocalPin(firstPage, email);

  const second = await browser.newContext(device);
  const secondPage = await second.newPage();
  await secondPage.goto("/configuracion#dispositivos");
  await secondPage.getByLabel("Correo").fill(email);
  await secondPage.getByLabel("Contraseña").fill(password);
  await secondPage.getByRole("button", { name: "Iniciar sesión" }).click();
  await secondPage.getByLabel("Nombre de este celular").fill("Mostrador B");
  await secondPage.getByRole("button", { name: "Preparar turno en este celular" }).click();
  await expect(secondPage.getByText("Turno preparado.")).toBeVisible();
  await enterLocalPin(secondPage, email);

  await firstPage.goto("/ventas");
  await firstPage.getByLabel("Fondo inicial (COP)").fill("10000");
  await firstPage.getByRole("button", { name: "Abrir caja" }).click();
  await expect(firstPage.getByRole("heading", { name: /Esperado/ })).toBeVisible();

  await firstPage.getByLabel("Nombre de la cuenta").fill("Mesa 4 · Ana");
  await firstPage.getByRole("button", { name: "Abrir cuenta" }).click();
  await firstPage.getByRole("button", { name: /Café filtrado/ }).click();
  await firstPage.getByLabel("Cantidad de Café filtrado").fill("3");
  await firstPage.getByRole("button", { name: "Añadir producto" }).click();
  await firstPage.getByLabel("Efectivo recibido (COP)").fill("15000");
  await firstPage.getByRole("button", { name: "Cobrar cuenta completa" }).click();
  await expect(firstPage.getByText("Cobro registrado en efectivo.")).toBeVisible();

  await secondPage.goto("/ventas");
  await secondPage.getByRole("button", { name: /Mesa 4 · Ana/ }).click();
  await expect(
    secondPage.getByRole("heading", { name: "Correcciones y devoluciones" }),
  ).toBeVisible();
  await first.setOffline(true);
  await second.setOffline(true);
  for (const page of [firstPage, secondPage]) {
    await page.getByLabel("Qué se devuelve").selectOption({ label: "Café filtrado · hasta 3" });
    await page.getByLabel("Cantidad").fill("1");
    await page.getByLabel("Motivo del reembolso").fill("Una unidad devuelta en aislamiento");
    await page.getByRole("button", { name: "Reembolsar en efectivo" }).click();
    await expect(
      page.getByText(
        "Reembolso guardado localmente. Puede que otro celular ya haya reembolsado el cobro; se comprobará al sincronizar.",
      ),
    ).toBeVisible();
  }
  await first.setOffline(false);
  await firstPage.getByRole("button", { name: "Sincronizar ahora" }).click();
  await expect(
    firstPage.getByText(
      "Sincronización manual terminada. Las operaciones enviadas conservan sus identificadores para reintentos seguros.",
    ),
  ).toBeVisible();
  await second.setOffline(false);
  await secondPage.getByRole("button", { name: "Sincronizar ahora" }).click();
  await expect(
    secondPage.getByText(
      "Sincronización manual terminada. Las operaciones enviadas conservan sus identificadores para reintentos seguros.",
    ),
  ).toBeVisible();
  await firstPage.getByRole("button", { name: "Actualizar operaciones" }).click();
  await expect(firstPage.getByRole("heading", { name: "Conflictos de reembolso" })).toBeVisible();
  await firstPage
    .getByRole("textbox", { name: "Motivo", exact: true })
    .fill("El segundo registro repitió el mismo billete");
  await firstPage
    .getByRole("button", { name: /Duplicado: excluir/ })
    .first()
    .click();
  await expect(
    firstPage.getByText(
      "Reembolso duplicado conciliado; ambos registros permanecen en el historial.",
    ),
  ).toBeVisible();
  await firstPage.getByRole("button", { name: /Mesa 4 · Ana/ }).click();
  await expect(
    firstPage.getByText(/Duplicado conciliado, excluido del saldo de caja/),
  ).toBeVisible();

  await second.setOffline(true);
  await secondPage.getByLabel("Dirección del movimiento").selectOption("out");
  await secondPage.getByLabel("Importe (COP)").fill("1");
  await secondPage.getByLabel("Concepto").fill("Retiro pendiente en celular perdido");
  await secondPage.getByRole("button", { name: "Registrar movimiento" }).click();
  await expect(
    secondPage.getByText(
      "Movimiento guardado en este celular; el total visible queda parcial hasta sincronizar.",
    ),
  ).toBeVisible();

  await firstPage.goto("/configuracion#dispositivos");
  const lostDeviceCard = firstPage
    .locator(".registered-devices article")
    .filter({ hasText: "Mostrador B" });
  await lostDeviceCard.getByRole("button", { name: "Declarar perdido" }).click();
  await firstPage
    .getByLabel("Motivo de pérdida de Mostrador B")
    .fill("No volvió a sincronizar antes del cierre");
  await lostDeviceCard.getByRole("button", { name: "Confirmar pérdida" }).click();
  await expect(
    firstPage.getByText(
      "Celular declarado perdido y revocado. Sus pendientes quedan por revisar si reaparece.",
    ),
  ).toBeVisible();
  await firstPage.goto("/ventas");
  await firstPage.getByRole("button", { name: "Actualizar operaciones" }).click();
  await expect(firstPage.getByText("Perdido · operaciones locales sin verificar")).toBeVisible();
  await firstPage.getByRole("button", { name: "Terminar y sincronizar este celular" }).click();
  await expect(
    firstPage.getByText("Este celular terminó y sincronizó sus movimientos de caja."),
  ).toBeVisible();
  await firstPage
    .getByLabel("Motivo del cierre con celulares perdidos")
    .fill(
      "El retiro local de Mostrador B no se pudo verificar; la diferencia se conserva sin completar la caja.",
    );
  await firstPage.getByLabel("Efectivo contado (COP)").fill("19999");
  await firstPage.getByRole("button", { name: "Cerrar caja" }).click();
  await expect(
    firstPage.getByRole("heading", { name: "Cierres incompletos por celular perdido" }),
  ).toBeVisible();
  await firstPage.screenshot({
    path: `.scratch/mvp-implementacion/evidence/31/cierre-pendiente-celular-perdido-${testInfo.project.name}.png`,
    fullPage: true,
  });
  if (testInfo.project.name === "chromium") {
    await firstPage.screenshot({
      path: ".scratch/mvp-implementacion/evidence/12/cierre-pendiente-celular-perdido.png",
      fullPage: true,
    });
  }
  await firstPage
    .getByRole("textbox", { name: "Motivo de declarar irrecuperables las operaciones" })
    .fill("No se recuperó el celular y el archivo permanece fuera del negocio.");
  await firstPage.getByRole("button", { name: "Declarar operaciones irrecuperables" }).click();
  await expect(
    firstPage.getByText(
      "El cierre quedó resuelto como irrecuperable con motivo e historial. No se reconstruyeron operaciones ausentes.",
    ),
  ).toBeVisible();
  await firstPage.screenshot({
    path: `.scratch/mvp-implementacion/evidence/31/reembolso-duplicado-resuelto-${testInfo.project.name}.png`,
    fullPage: true,
  });
  if (testInfo.project.name === "chromium") {
    await firstPage.screenshot({
      path: ".scratch/mvp-implementacion/evidence/12/revision-reembolso-duplicado.png",
      fullPage: true,
    });
  }
  await first.close();
  await second.close();
});
