import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";

async function openModuleNavigation(page: Page) {
  const trigger = page.getByRole("button", { name: "Abrir navegación" });
  if (await trigger.isVisible()) await trigger.click();
  return page.getByRole("navigation", { name: "Módulos disponibles" });
}

async function closeModuleNavigation(page: Page) {
  if (await page.getByRole("dialog", { name: "Navegación" }).isVisible()) {
    await page.getByRole("button", { name: "Cerrar", exact: true }).click();
  }
}

test("configura módulos, identidad y un producto con precio consultable", async ({
  page,
}, testInfo) => {
  test.setTimeout(120_000);
  await page.goto("/configuracion");
  const account = `nomos-setup-${randomUUID()}@example.test`;
  await page.getByLabel("Correo").fill(account);
  await page.getByLabel("Contraseña").fill(`Local-${randomUUID()}!`);
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page.getByRole("heading", { name: "Crea el negocio" })).toBeVisible();

  await page.getByLabel("Nombre del negocio").fill("Café Horizonte");
  await page.getByRole("button", { name: "Crear negocio" }).click();
  await expect(page.getByRole("heading", { name: "Identidad y operación" })).toBeVisible();

  await page.getByLabel("Nombre", { exact: true }).fill("Café Horizonte Centro");
  await page.getByLabel("Moneda de operación").selectOption("USD");
  await page.getByLabel("Formato regional").selectOption("en-US");
  await page.getByLabel("Forma de registrar el efectivo").selectOption("exact");
  await page.getByLabel("Reembolsos").selectOption("total_and_items");
  await page.getByRole("button", { name: "Terracota", exact: true }).click();
  const tables = page.getByRole("checkbox", { name: /^Mesas/ });
  const expenses = page.getByRole("checkbox", { name: /^Gastos/ });
  const saveConfiguration = async () => {
    const response = page.waitForResponse((candidate) =>
      candidate.url().includes("/rpc/update_business_configuration"),
    );
    await page.getByRole("button", { name: "Guardar cambios" }).click();
    expect((await response).ok()).toBe(true);
    await page.waitForResponse(
      (candidate) =>
        candidate.request().method() === "GET" &&
        new URL(candidate.url()).pathname.endsWith("/rest/v1/test_businesses"),
    );
  };
  await tables.check();
  await expenses.check();
  await expect(expenses).toBeChecked();
  await saveConfiguration();
  await expect(
    page.getByText(
      "Configuración del negocio guardada. Los celulares deben sincronizar antes de operar con las reglas nuevas.",
    ),
  ).toBeVisible();
  const moduleNavigation = await openModuleNavigation(page);
  await moduleNavigation.getByRole("button", { name: "Operación" }).click();
  await expect(moduleNavigation.getByRole("link", { name: "Pedidos" })).toBeVisible();
  await expect(moduleNavigation.getByRole("link", { name: "Mesas" })).toBeVisible();
  await expect(moduleNavigation.getByRole("link", { name: "Gastos" })).toBeVisible();
  await expect(moduleNavigation.getByRole("link", { name: "Inventario" })).toHaveCount(0);
  await closeModuleNavigation(page);
  await expect(expenses).toBeChecked();
  await expenses.uncheck();
  await saveConfiguration();
  await expect(page.getByText("Configuración del negocio guardada.")).toBeVisible();
  await openModuleNavigation(page);
  await expect(moduleNavigation.getByRole("link", { name: "Gastos" })).toHaveCount(0);
  await closeModuleNavigation(page);
  await expenses.check();
  await expect(expenses).toBeChecked();
  await saveConfiguration();
  await expect(page.getByText("Configuración del negocio guardada.")).toBeVisible();
  await openModuleNavigation(page);
  await expect(moduleNavigation.getByRole("link", { name: "Gastos" })).toBeVisible();
  await closeModuleNavigation(page);

  await page.getByLabel("Producto").fill("Pan de masa madre");
  await page.getByLabel("Precio de venta (USD)").fill("12.50");
  await page.getByLabel("Cómo se vende").selectOption("amount");
  await page.getByRole("button", { name: "Guardar producto" }).click();
  await expect(page.getByText("Pan de masa madre")).toBeVisible();
  await expect(page.getByText("$12.50")).toBeVisible();
  await expect(page.getByText("Venta por importe")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Personas y permisos" })).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath("configuracion-catalogo.png"),
    fullPage: true,
  });

  await page.goto("/configuracion#dispositivos");
  await expect(page.getByRole("heading", { name: "Preparar este dispositivo" })).toBeVisible();
  await expect(
    page
      .getByRole("group", { name: "Personas que podrán iniciar sesión con PIN" })
      .getByRole("checkbox", { name: new RegExp(account) }),
  ).toBeChecked();
  await page.getByLabel("Nombre de este celular").fill("Celular de mostrador");
  await page.getByRole("button", { name: "Preparar turno en este celular" }).click();
  await expect(page.getByText("Turno preparado.")).toBeVisible();
  await page.goto("/configuracion");
  await expenses.uncheck();
  await expect(expenses).not.toBeChecked();
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByRole("status")).toContainText(
    /Los cambios sensibles esperan sincronización\. Celular de mostrador\./,
  );
  if (testInfo.project.name === "chromium") {
    await page.screenshot({
      path: ".scratch/mvp-implementacion/evidence/13/cambio-sensible-pendiente.png",
      fullPage: true,
    });
  }
  await page.goto("/configuracion#dispositivos");
  const setupPin = page.getByLabel(`PIN local de ${account}`);
  await setupPin.pressSequentially("042681");
  await expect(setupPin).toHaveValue("042681");
  await setupPin.press("Tab");
  await page.getByRole("button", { name: "Guardar PIN" }).click();
  const loginPin = page.getByLabel("Entrar con PIN en este celular");
  await loginPin.pressSequentially("042681");
  await expect(loginPin).toHaveValue("042681");
  await loginPin.press("Tab");
  await page.getByRole("button", { name: "Iniciar sesión local" }).click();
  await expect(page.getByText(`Sesión local: ${account}`)).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath("turno-preparado-pin-local.png"),
    fullPage: true,
  });

  await page.goto("/viabilidad/sync");
  await page.context().setOffline(true);
  await page.getByLabel("Etiqueta de operación").fill("Guardado con PIN local");
  await page.getByRole("button", { name: "Guardar en este dispositivo" }).click();
  await expect(page.getByText("Guardado con PIN local")).toBeVisible();
  await expect(
    page.getByText(
      "Operación guardada en este dispositivo. Sigue pendiente hasta que elijas sincronizar.",
    ),
  ).toBeVisible();
  const pending = await page.evaluate(
    () =>
      new Promise<Record<string, unknown>>((resolve, reject) => {
        const request = indexedDB.open("nomos-sync-viability");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const transaction = request.result.transaction("pending", "readonly");
          const records = transaction.objectStore("pending").getAll();
          records.onsuccess = () =>
            resolve(
              records.result.find((record) => record.label === "Guardado con PIN local") ?? {},
            );
          records.onerror = () => reject(records.error);
        };
      }),
  );
  expect(pending).toMatchObject({
    authorUserId: expect.any(String),
    originDeviceId: expect.any(String),
  });
  await page.context().setOffline(false);
  await page.getByRole("button", { name: /Sincronizar ahora/ }).click();
  await expect(
    page.getByText(
      "Sincronización completada. Los datos recibidos se combinaron con los guardados en este dispositivo.",
    ),
  ).toBeVisible();
  const authorization = await page.evaluate(
    () =>
      new Promise<Record<string, unknown>>((resolve, reject) => {
        const request = indexedDB.open("nomos-device-access");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const transaction = request.result.transaction("authorizations", "readonly");
          const values = transaction.objectStore("authorizations").getAll();
          values.onsuccess = () =>
            resolve(
              values.result.find(
                (item) => item.deviceId === localStorage.getItem("nomos-sync-device-id"),
              ) ?? {},
            );
          values.onerror = () => reject(values.error);
        };
      }),
  );
  expect(authorization.configurationRevision).toEqual(expect.any(Number));
  expect(
    (authorization.snapshot as { business: { enabled_modules: string[] } }).business
      .enabled_modules,
  ).toContain("gastos");
  await page.goto("/configuracion");
  await page.getByRole("checkbox", { name: /^Gastos/ }).uncheck();
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText("Configuración del negocio guardada.")).toBeVisible();
  await page.goto("/viabilidad/local");
  await expect(page.getByText("Disponible sin conexión")).toBeVisible();
  await page.goto("/ventas");
  await expect(page.getByRole("heading", { name: "Abrir caja del turno" })).toBeVisible();
  const salesNavigation = await openModuleNavigation(page);
  await expect(salesNavigation.getByRole("link", { name: "Pedidos" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await salesNavigation.getByRole("link", { name: "Mesas" }).click();
  await expect(page).toHaveURL(/#mesas$/);
  await openModuleNavigation(page);
  await expect(salesNavigation.getByRole("link", { name: "Mesas" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await salesNavigation.getByRole("link", { name: "Pedidos" }).click();
  await openModuleNavigation(page);
  await expect(salesNavigation.getByRole("link", { name: "Pedidos" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await closeModuleNavigation(page);
  await page.getByLabel("Fondo inicial (USD)").fill("10.00");
  const openCashRequest = page
    .waitForRequest((request) => request.url().includes("/rpc/open_business_cash"), {
      timeout: 3000,
    })
    .catch(() => null);
  await page.getByRole("button", { name: "Abrir caja" }).click();
  const openedRequest = await openCashRequest;
  if (!openedRequest) throw new Error("No se envió la solicitud RPC de apertura de caja.");
  const openResponse = await openedRequest.response();
  expect(openResponse?.status()).toBe(200);
  await expect(page.getByRole("status")).toContainText(
    "Caja abierta para los celulares seleccionados.",
  );
  await page.getByLabel("Nombre de la cuenta").fill("Mostrador del turno");
  await page.getByRole("button", { name: "Abrir cuenta" }).click();
  await page.getByRole("button", { name: /Pan de masa madre/ }).click();
  await page.getByLabel("Importe de Pan de masa madre (USD)").fill("20.00");
  await page.getByRole("button", { name: "Añadir producto" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Pan de masa madre" })).toContainText(
    "$20.00",
  );
  await expect(
    page.getByText("Cobro rápido configurado: recibe exactamente $20.00."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Cobrar cuenta completa" }).click();
  await expect(page.getByText("Cobro registrado en efectivo.")).toBeVisible();
  await expect(page.getByText(/Recibido \$20\.00 · Cambio \$0\.00/)).toBeVisible();
  await page
    .getByLabel("Qué se devuelve")
    .selectOption({ label: "Pan de masa madre · línea completa" });
  await page.getByLabel("Motivo del reembolso").fill("Pedido devuelto completo");
  await page.getByRole("button", { name: "Reembolsar en efectivo" }).click();
  await expect(
    page.getByText("Reembolso registrado en la caja abierta y vinculado al cobro original."),
  ).toBeVisible();
  await expect(page.getByText("$20.00 · Pedido devuelto completo")).toBeVisible();
  await page.getByLabel("Efectivo recibido correcto (USD)").fill("22.00");
  await page
    .getByLabel("Motivo de la corrección")
    .fill("Se corrigió el efectivo recibido capturado");
  await page.getByRole("button", { name: "Corregir el registro" }).click();
  await expect(
    page.getByText("Corrección registrada sin cambiar el efectivo de caja."),
  ).toBeVisible();
  await expect(page.getByText(/Recibido corregido: \$22\.00/)).toBeVisible();
  await page
    .getByLabel("Cancelar un producto cobrado")
    .selectOption({ label: "Pan de masa madre" });
  await page.getByLabel("Motivo de cancelación").fill("El cliente desistió del producto");
  await page.getByRole("button", { name: "Cancelar producto cobrado" }).click();
  await expect(page.getByText("Producto cancelado con vínculo al reembolso.")).toBeVisible();
  await expect(page.getByText(/El cliente desistió del producto/)).toBeVisible();
  if (testInfo.project.name === "chromium") {
    await page.screenshot({
      path: ".scratch/mvp-implementacion/evidence/10/correccion-reembolso.png",
      fullPage: true,
    });
  }

  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.context().setOffline(true);
  await page.getByLabel("Nombre de la cuenta").fill("Venta desconectada");
  await page.getByRole("button", { name: "Abrir cuenta" }).click();
  await page.getByRole("button", { name: /Pan de masa madre/ }).click();
  await page.getByLabel("Importe de Pan de masa madre (USD)").fill("5.00");
  await page.getByRole("button", { name: "Añadir producto" }).click();
  await page.getByRole("button", { name: "Cobrar cuenta completa" }).click();
  await expect(page.getByText(/Recibido \$5\.00 · Cambio \$0\.00/)).toBeVisible();
  await expect(page.getByText("Cobrado · pendiente de sincronizar")).toBeVisible();
  await expect(page.getByText("3 operaciones pendientes de sincronizar")).toBeVisible();
  if (testInfo.project.name === "chromium") {
    await page.screenshot({
      path: ".scratch/mvp-implementacion/evidence/09/venta-offline-pendiente.png",
      fullPage: true,
    });
  }
  await page.context().setOffline(false);
  await page.getByRole("button", { name: "Sincronizar ahora" }).click();
  await expect(
    page.getByText(
      "Sincronización manual terminada. Las operaciones enviadas conservan sus identificadores para reintentos seguros.",
    ),
  ).toBeVisible();
  await expect(page.getByText("Cobrado · pendiente de sincronizar")).toHaveCount(0);
  await expect(page.getByText("Cobrado", { exact: true }).last()).toBeVisible();
  if (testInfo.project.name === "chromium") {
    await page.screenshot({
      path: ".scratch/mvp-implementacion/evidence/09/venta-sincronizada.png",
      fullPage: true,
    });
  }
  await page.context().setOffline(true);
  await page.getByLabel("Qué se devuelve").selectOption("");
  await page.getByLabel("Motivo del reembolso").fill("Cliente lo devolvió offline");
  await page.getByRole("button", { name: "Reembolsar en efectivo" }).click();
  await expect(
    page.getByText(
      "Reembolso guardado localmente. Puede que otro celular ya haya reembolsado el cobro; se comprobará al sincronizar.",
    ),
  ).toBeVisible();
  await page.context().setOffline(false);
  await page.getByRole("button", { name: "Sincronizar ahora" }).click();
  await expect(
    page.getByText(
      "Sincronización manual terminada. Las operaciones enviadas conservan sus identificadores para reintentos seguros.",
    ),
  ).toBeVisible();
  await expect(page.getByText("$5.00 · Cliente lo devolvió offline")).toBeVisible();

  await page.getByLabel("Nombre de la cuenta").fill("Cuenta pendiente del siguiente turno");
  await page.getByRole("button", { name: "Abrir cuenta" }).click();
  await page.getByRole("button", { name: /Pan de masa madre/ }).click();
  await page.getByLabel("Importe de Pan de masa madre (USD)").fill("3.00");
  await page.getByRole("button", { name: "Añadir producto" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Pan de masa madre" })).toContainText(
    "$3.00",
  );
  await page.context().setOffline(true);
  await expect(page.getByText("Sin conexión · cambios locales")).toBeVisible();
  await page.getByLabel("Dirección del movimiento").selectOption("in");
  await page.getByLabel("Importe (USD)").fill("2.00");
  await page.getByLabel("Concepto").fill("Añadir cambio");
  await page.getByRole("button", { name: "Registrar movimiento" }).click();
  await expect(
    page.getByText(
      "Movimiento guardado en este celular; el total visible queda parcial hasta sincronizar.",
    ),
  ).toBeVisible();
  await expect(page.getByText("1 operación pendiente de sincronizar")).toBeVisible();
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open("nomos-sales");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const transaction = request.result.transaction("operations", "readwrite");
          const store = transaction.objectStore("operations");
          const records = store.getAll();
          records.onsuccess = () => {
            const movement = records.result.find(
              (item: { kind: string; payload: Record<string, unknown> }) =>
                item.kind === "cash_movement" && item.payload.reason === "Añadir cambio",
            );
            if (!movement) {
              reject(new Error("No se encontró el movimiento offline"));
              return;
            }
            movement.createdAt = new Date(Date.now() - 10 * 60_000).toISOString();
            store.put(movement);
          };
          records.onerror = () => reject(records.error);
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error);
        };
      }),
  );
  await page.context().setOffline(false);
  await page.getByRole("button", { name: "Sincronizar ahora" }).click();
  await expect(
    page.getByText(
      "Sincronización manual terminada. Las operaciones enviadas conservan sus identificadores para reintentos seguros.",
    ),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Esperado $12.00" })).toBeVisible();
  const reviewSection = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: "Por revisar" }) });
  await expect(reviewSection.getByRole("heading", { name: "Horas dudosas" })).toBeVisible();
  await expect(reviewSection).toBeVisible();
  await reviewSection.getByLabel("Motivo").fill("Hora confirmada con el recibo local");
  await reviewSection.getByRole("button", { name: "Confirmar hora recibida" }).click();
  await expect(page.getByText("Hora revisada y conservada en el historial.")).toBeVisible();
  await expect(reviewSection).toContainText("operations.review");
  if (testInfo.project.name === "chromium") {
    await page.screenshot({
      path: ".scratch/mvp-implementacion/evidence/13/hora-revisada.png",
      fullPage: true,
    });
  }
  await page.getByLabel("Dirección del movimiento").selectOption("out");
  await page.getByLabel("Importe (USD)").fill("1.00");
  await page.getByLabel("Concepto").fill("Retirar cambio");
  await page.getByRole("button", { name: "Registrar movimiento" }).click();
  await expect(page.getByRole("heading", { name: "Esperado $11.00" })).toBeVisible();
  const movementRecord = page.getByRole("listitem").filter({ hasText: "Retirar cambio" });
  await expect(movementRecord).toContainText(account);
  await expect(movementRecord).toContainText("Permiso: Cobrar caja");
  await page.getByRole("button", { name: "Terminar y sincronizar este celular" }).click();
  await expect(
    page.getByText("Este celular terminó y sincronizó sus movimientos de caja."),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Registrar movimiento" })).toBeDisabled();
  await page.getByLabel("Efectivo contado (USD)").fill("11.00");
  await page.getByRole("button", { name: "Cerrar caja" }).click();
  await expect(
    page.getByText(
      "Caja cerrada. Diferencia: $0.00. Las cuentas abiertas continúan en el siguiente turno.",
    ),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Abrir caja del turno" })).toBeVisible();
  await page.getByLabel("Fondo inicial (USD)").fill("0.00");
  await page.getByRole("button", { name: "Abrir caja" }).click();
  await expect(
    page.getByRole("button", { name: "Cuenta pendiente del siguiente turno" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Cuenta pendiente del siguiente turno" }).click();
  await expect(page.getByText("Pan de masa madre · Entregado")).toBeVisible();
  await page.getByRole("button", { name: "Cobrar cuenta completa" }).click();
  await expect(page.getByRole("heading", { name: "Esperado $3.00" })).toBeVisible();
  if (testInfo.project.name === "chromium") {
    await page.screenshot({
      path: ".scratch/mvp-implementacion/evidence/11/cierre-con-movimientos.png",
      fullPage: true,
    });
  }
  await page.screenshot({
    path: `.scratch/mvp-implementacion/evidence/31/venta-reembolso-cierre-${testInfo.project.name}.png`,
    fullPage: true,
  });
});
