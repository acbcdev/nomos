import { devices, expect, test, type BrowserContext, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";

for (const firstReconnectOrder of ["A→B", "B→A"] as const)
  test(`inventory reconnect order ${firstReconnectOrder} preserves the integrated inventory workflow`, async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    const email = `nomos-inventory-reconnect-${randomUUID()}@example.test`,
      password = `Local-${randomUUID()}!`;
    const device =
      test.info().project.name === "chromium-mobile"
        ? devices["Pixel 7"]
        : test.info().project.name === "webkit-mobile"
          ? devices["iPhone 17"]
          : {};
    const first = await browser.newContext(device);
    let second: BrowserContext | null = null;
    const firstPage = await first.newPage();
    let secondPage: Page;
    const prepareDevice = async (page: Page, name: string, createAccount = false) => {
      if (createAccount) {
        await page.goto("/configuracion");
        await page.getByLabel("Correo").fill(email);
        await page.getByLabel("Contraseña").fill(password);
        await page.getByRole("button", { name: "Crear cuenta" }).click();
        await page.getByLabel("Nombre del negocio").fill("Reconexión de inventario");
        await page.getByRole("button", { name: "Crear negocio" }).click();
        await page.getByLabel("Nombre", { exact: true }).fill("Reconexión de inventario");
        await page.getByLabel("Moneda de operación").selectOption("USD");
        await page.getByLabel("Formato regional").selectOption("en-US");
        await page.getByRole("checkbox", { name: /^Pedidos/ }).check();
        await page.getByRole("checkbox", { name: /^Mesas/ }).check();
        await page.getByRole("checkbox", { name: /^Inventario/ }).check();
        await page.getByRole("checkbox", { name: /^Gastos/ }).check();
        await page.getByRole("checkbox", { name: /^Notas/ }).check();
        await page.getByRole("button", { name: "Guardar cambios" }).click();
        await expect(page.getByText(/Configuración del negocio guardada/)).toBeVisible();
        await page.getByLabel("Producto").fill("Café");
        await page.getByLabel("Precio de venta (USD)").fill("1.25");
        await page.getByLabel("Cómo se vende").selectOption("quantity");
        await page.getByRole("button", { name: "Guardar producto" }).click();
        await expect(
          page.getByText("Producto guardado. Su precio queda visible en el catálogo."),
        ).toBeVisible();
        await page.getByLabel("Producto").fill("Galleta");
        await page.getByLabel("Precio de venta (USD)").fill("2.00");
        await page.getByLabel("Cómo se vende").selectOption("quantity");
        await page.getByRole("button", { name: "Guardar producto" }).click();
        await expect(
          page.getByText("Producto guardado. Su precio queda visible en el catálogo."),
        ).toBeVisible();
        await page
          .getByRole("checkbox", { name: "Registrar mermas y devoluciones físicas" })
          .check();
        await expect(page.getByText("Permiso actualizado.")).toBeVisible();
        await page.goto("/inventario");
        await page.getByLabel("Nombre del ingrediente").fill("Harina");
        await page.getByRole("button", { name: "Añadir a Inventario" }).click();
        await expect(page.getByText("Harina", { exact: true })).toBeVisible();
        await page.goto("/configuracion#dispositivos");
      } else await page.goto("/configuracion#dispositivos");
      await expect(page.getByLabel("Nombre de este celular")).toBeVisible();
      await page.getByLabel("Nombre de este celular").fill(name);
      await page.getByRole("button", { name: "Preparar turno en este celular" }).click();
      const localPin = page.getByLabel(`PIN local de ${email}`);
      await localPin.pressSequentially("042681");
      await expect(localPin).toHaveValue("042681");
      await localPin.press("Tab");
      await expect(localPin).toHaveValue("042681");
      await page.getByRole("button", { name: "Guardar PIN" }).click();
      await expect(
        page.getByText("PIN guardado solo en este celular. Se almacenó un verificador, no el PIN."),
      ).toBeVisible();
      const loginPin = page.getByLabel("Entrar con PIN en este celular");
      await loginPin.pressSequentially("042681");
      await expect(loginPin).toHaveValue("042681");
      await loginPin.press("Tab");
      await expect(loginPin).toHaveValue("042681");
      await page.getByRole("button", { name: "Iniciar sesión local" }).click();
      await expect(page.getByText(`Sesión local: ${email}`)).toBeVisible();
      await page.goto("/viabilidad/sync");
      await page.getByRole("button", { name: /Sincronizar ahora/ }).click();
      await expect(page.getByText(/Sincronización completada/)).toBeVisible();
    };
    const addOfflineEntry = async (page: Page, context: BrowserContext, quantity: string) => {
      await page.goto("/inventario");
      await expect(page.getByText(/Ingrediente · \d+ g/)).toBeVisible();
      await context.setOffline(true);
      await expect(page.getByText(/Sin conexión/)).toBeVisible();
      await page.locator("#inventory-item").selectOption({ index: 1 });
      await page.getByLabel("Tipo de entrada").selectOption("manual_entry");
      await page.getByLabel("Cantidad recibida").fill(quantity);
      await page.getByLabel("Unidad", { exact: true }).selectOption("g");
      await page.getByRole("button", { name: "Guardar entrada" }).click();
      await expect(
        page.getByText("Entrada guardada en este celular. Pendiente de sincronizar."),
      ).toBeVisible();
    };
    const reconnect = async (page: Page, context: BrowserContext) => {
      await context.setOffline(false);
      await page.reload();
      await page.getByRole("button", { name: "Sincronizar ahora" }).click();
      await expect(page.getByText(/Sincronización manual terminada\./)).toBeVisible();
    };
    try {
      await prepareDevice(firstPage, "Simulador A", true);
      const firstDeviceId = await firstPage.evaluate(() =>
        localStorage.getItem("nomos-sync-device-id"),
      );
      await firstPage.goto("/inventario");
      await firstPage.locator("#inventory-item").selectOption({ label: "Harina · saldo 0 g" });
      await firstPage.getByLabel("Tipo de entrada").selectOption("manual_entry");
      const receivedQuantity = firstPage.getByLabel("Cantidad recibida");
      await receivedQuantity.fill("100");
      await expect(receivedQuantity).toHaveValue("100");
      await receivedQuantity.press("Tab");
      await firstPage.getByLabel("Unidad", { exact: true }).selectOption("g");
      await firstPage.getByRole("button", { name: "Guardar entrada" }).click();
      await expect(firstPage.getByText("Ingrediente · 100 g")).toBeVisible();
      second = await browser.newContext({ ...device, storageState: await first.storageState() });
      await second.addInitScript(
        (id) => localStorage.setItem("nomos-sync-device-id", id),
        randomUUID(),
      );
      secondPage = await second.newPage();
      await prepareDevice(secondPage, "Simulador B");
      await expect
        .poll(() => secondPage.evaluate(() => localStorage.getItem("nomos-sync-device-id")))
        .not.toBe(firstDeviceId);
      await firstPage.goto("/viabilidad/sync");
      await firstPage.getByRole("button", { name: /Sincronizar ahora/ }).click();
      await expect(firstPage.getByText(/Sincronización completada/)).toBeVisible();
      await secondPage.goto("/viabilidad/sync");
      await secondPage.getByRole("button", { name: /Sincronizar ahora/ }).click();
      await expect(secondPage.getByText(/Sincronización completada/)).toBeVisible();
      await firstPage.goto("/viabilidad/sync");
      await firstPage.getByRole("button", { name: /Sincronizar ahora/ }).click();
      await expect(firstPage.getByText(/Sincronización completada/)).toBeVisible();
      await firstPage.goto("/inventario");
      await secondPage.goto("/inventario");
      await addOfflineEntry(firstPage, first, "50");
      await addOfflineEntry(secondPage, second, "50");
      if (firstReconnectOrder === "A→B") {
        await reconnect(firstPage, first);
        await expect(firstPage.getByText("Ingrediente · 150 g")).toBeVisible();
        await reconnect(secondPage, second);
        await expect(secondPage.getByText("Ingrediente · 200 g")).toBeVisible();
      } else {
        await reconnect(secondPage, second);
        await expect(secondPage.getByText("Ingrediente · 150 g")).toBeVisible();
        await reconnect(firstPage, first);
        await expect(firstPage.getByText("Ingrediente · 200 g")).toBeVisible();
      }
      await firstPage.goto("/inventario");
      await secondPage.goto("/inventario");
      await addOfflineEntry(firstPage, first, "25");
      await addOfflineEntry(secondPage, second, "25");
      if (firstReconnectOrder === "A→B") {
        await reconnect(secondPage, second);
        await expect(secondPage.getByText("Ingrediente · 225 g")).toBeVisible();
        await reconnect(firstPage, first);
        await expect(firstPage.getByText("Ingrediente · 250 g")).toBeVisible();
      } else {
        await reconnect(firstPage, first);
        await expect(firstPage.getByText("Ingrediente · 225 g")).toBeVisible();
        await reconnect(secondPage, second);
        await expect(secondPage.getByText("Ingrediente · 250 g")).toBeVisible();
      }

      await firstPage.goto("/inventario");
      await firstPage.locator("#inventory-item").selectOption({ label: "Harina · saldo 250 g" });
      await firstPage.getByLabel("Cantidad de paquetes").fill("1");
      await firstPage.getByLabel("Contenido de cada paquete (opcional)").fill("100");
      await firstPage.getByLabel("Unidad del contenido").selectOption("g");
      await firstPage
        .getByLabel("Precio total de compra en unidades menores (opcional)")
        .fill("2500");
      await firstPage.getByRole("button", { name: "Guardar entrada" }).click();
      await expect(firstPage.getByText(/Entrada registrada/)).toBeVisible();
      const expensesLoaded = firstPage.waitForResponse(
        (response) =>
          response.url().includes("/rpc/list_business_expense_inventory_links") && response.ok(),
      );
      const inventoryLoaded = firstPage.waitForResponse(
        (response) =>
          response.url().includes("/rpc/list_business_inventory_movements") && response.ok(),
      );
      await firstPage.goto("/gastos");
      await Promise.all([expensesLoaded, inventoryLoaded]);
      const expenseAmount = firstPage.getByLabel("Importe (USD)");
      await expenseAmount.fill("25.00");
      await expect(expenseAmount).toHaveValue("25.00");
      await firstPage.getByLabel("Concepto").fill("Compra de harina");
      await firstPage.getByRole("button", { name: "Guardar gasto" }).click();
      await expect(firstPage.getByText("Gasto registrado.")).toBeVisible();
      await firstPage.goto("/inventario");
      await firstPage.getByLabel("Gasto").selectOption({ index: 1 });
      await firstPage.getByLabel("Entrada de Inventario").selectOption({ index: 1 });
      await firstPage.getByRole("button", { name: "Vincular registros existentes" }).click();
      await expect(
        firstPage.getByText(
          "Gasto y entrada vinculados; ningún registro ni movimiento de caja se duplicó.",
        ),
      ).toBeVisible();
      await firstPage.goto("/notas");
      await firstPage.getByLabel("Nombre de la receta").fill("Base de tres cafés");
      await firstPage.getByLabel("Cantidad resultante (opcional)").fill("3");
      await firstPage.getByLabel("Unidad del resultado").fill("unit");
      await firstPage
        .getByLabel("Ingrediente conocido (selección explícita)")
        .selectOption({ label: "Harina" });
      await firstPage.getByLabel("Cantidad", { exact: true }).fill("100");
      await firstPage.getByLabel("Unidad", { exact: true }).fill("g");
      await firstPage.getByRole("button", { name: "Guardar receta" }).click();
      await expect(firstPage.getByText(/Receta guardada como referencia/)).toBeVisible();
      await firstPage.goto("/inventario");
      await firstPage
        .getByLabel("Receta para Café")
        .selectOption({ label: "Base de tres cafés · 3 unit · v1" });
      await firstPage
        .getByRole("article")
        .filter({ hasText: "Café · sin receta vinculada" })
        .getByRole("button", { name: "Guardar vínculo" })
        .click();
      await expect(
        firstPage.getByText(
          "Vínculo de receta guardado. Los próximos pedidos conservarán esta versión al sincronizarse.",
        ),
      ).toBeVisible();
      await firstPage.getByLabel("Tipo", { exact: true }).selectOption("product");
      await firstPage.getByLabel("Producto terminado").selectOption({ label: "Galleta" });
      await firstPage.getByRole("button", { name: "Añadir a Inventario" }).click();
      await expect(
        firstPage.getByText("Producto terminado · 0 unit", { exact: true }),
      ).toBeVisible();
      await firstPage.locator("#inventory-item").selectOption({ label: "Galleta · saldo 0 unit" });
      await firstPage.getByLabel("Tipo de entrada").selectOption("manual_entry");
      await firstPage.getByLabel("Cantidad recibida").fill("3");
      await firstPage.getByLabel("Unidad", { exact: true }).selectOption("unit");
      await firstPage.getByRole("button", { name: "Guardar entrada" }).click();
      await expect(
        firstPage.getByText(
          "Entrada registrada; la cantidad se convirtió a la unidad base del artículo.",
        ),
      ).toBeVisible();
      await firstPage.goto("/viabilidad/sync");
      await firstPage.getByRole("button", { name: /Sincronizar ahora/ }).click();
      await expect(firstPage.getByText(/Sincronización completada/)).toBeVisible();
      await secondPage.goto("/viabilidad/sync");
      await secondPage.getByRole("button", { name: /Sincronizar ahora/ }).click();
      await expect(secondPage.getByText(/Sincronización completada/)).toBeVisible();
      await firstPage.goto("/viabilidad/sync");
      await firstPage.getByRole("button", { name: /Sincronizar ahora/ }).click();
      await expect(firstPage.getByText(/Sincronización completada/)).toBeVisible();
      await firstPage.goto("/inventario");
      await firstPage
        .getByRole("article")
        .filter({ hasText: "Harina · saldo físico 350 g" })
        .getByRole("button", { name: "Repartir por partes iguales" })
        .click();
      await expect(
        firstPage.getByText(/Cupo repartido por partes iguales|Cupos guardados/),
      ).toBeVisible();
      const galletaAllocations = firstPage
        .getByRole("article")
        .filter({ hasText: "Galleta · saldo físico 3 unit" });
      const firstAllocation = galletaAllocations.getByRole("spinbutton", { name: /^Simulador A/ });
      const secondAllocation = galletaAllocations.getByRole("spinbutton", { name: /^Simulador B/ });
      await expect(galletaAllocations.getByRole("button", { name: "Guardar cupos" })).toBeEnabled();
      await firstAllocation.fill("3");
      await expect(firstAllocation).toHaveValue("3");
      await secondAllocation.fill("0");
      await expect(firstAllocation).toHaveValue("3");
      await expect(secondAllocation).toHaveValue("0");
      await secondAllocation.press("Tab");
      await expect(firstAllocation).toHaveValue("3");
      await expect(secondAllocation).toHaveValue("0");
      await galletaAllocations.getByRole("button", { name: "Guardar cupos" }).click();
      await expect(
        firstPage.getByText(
          "Cupos guardados. Los celulares deben sincronizar antes de otro cambio.",
        ),
      ).toBeVisible();
      await expect(galletaAllocations.getByRole("button", { name: "Guardar cupos" })).toBeEnabled();
      await firstPage.goto("/viabilidad/sync");
      await firstPage.getByRole("button", { name: /Sincronizar ahora/ }).click();
      await expect(firstPage.getByText(/Sincronización completada/)).toBeVisible();
      await secondPage.goto("/viabilidad/sync");
      await secondPage.getByRole("button", { name: /Sincronizar ahora/ }).click();
      await expect(secondPage.getByText(/Sincronización completada/)).toBeVisible();
      await firstPage.goto("/viabilidad/sync");
      await firstPage.getByRole("button", { name: /Sincronizar ahora/ }).click();
      await expect(firstPage.getByText(/Sincronización completada/)).toBeVisible();
      await expect
        .poll(() => firstPage.evaluate(() => localStorage.getItem("nomos-sync-device-id")))
        .toBe(firstDeviceId);
      await expect
        .poll(() => secondPage.evaluate(() => localStorage.getItem("nomos-sync-device-id")))
        .not.toBe(firstDeviceId);
      await firstPage.goto("/inventario");
      const savedGalletaAllocations = firstPage
        .getByRole("article")
        .filter({ hasText: "Galleta · saldo físico 3 unit" });
      await expect(
        savedGalletaAllocations.getByRole("spinbutton", { name: /^Simulador A/ }),
      ).toHaveValue("3");
      await expect(
        savedGalletaAllocations.getByRole("spinbutton", { name: /^Simulador B/ }),
      ).toHaveValue("0");
      await firstPage.goto("/ventas");
      await firstPage.getByLabel("Fondo inicial (USD)").fill("20.00");
      await firstPage.getByRole("button", { name: "Abrir caja" }).click();
      await firstPage.getByLabel("Nombre de la cuenta").fill("Ana");
      await firstPage.getByRole("button", { name: "Abrir cuenta" }).click();
      await firstPage.getByRole("button", { name: /^Café/ }).click();
      await firstPage.getByLabel("Cantidad de Café").fill("3");
      await firstPage.getByLabel("Estado del producto").selectOption("pending");
      await firstPage.getByRole("button", { name: "Añadir producto" }).click();
      await firstPage.getByLabel("Cantidad del movimiento").fill("1");
      for (let i = 0; i < 3; i++)
        await firstPage.getByRole("button", { name: "Marcar listas" }).click();
      await expect(firstPage.getByText(/Listas 3 · Entregadas 0/)).toBeVisible();
      await firstPage.goto("/inventario");
      await expect(
        firstPage
          .getByRole("article")
          .filter({ hasText: "Harina · saldo físico 250 g" })
          .getByText(/Simulador A · usadas 100, reservadas 0, disponibles 75/),
      ).toBeVisible();
      await firstPage.goto("/ventas");
      await firstPage.getByRole("button", { name: /Ana/ }).click();
      await firstPage.getByRole("button", { name: /^Galleta/ }).click();
      await expect(
        firstPage.getByText("Cupo de este celular para Galleta: 3 disponibles · 0 reservadas."),
      ).toBeVisible();
      await firstPage.getByLabel("Cantidad de Galleta").fill("2");
      await firstPage.getByLabel("Estado del producto").selectOption("pending");
      await firstPage.getByRole("button", { name: "Añadir producto" }).click();
      await expect(
        firstPage.getByText("Cupo de este celular para Galleta: 1 disponibles · 2 reservadas."),
      ).toBeVisible();
      await firstPage.getByLabel("Cantidad del movimiento").fill("1");
      await firstPage.getByRole("button", { name: "Marcar listas" }).nth(1).click();
      await firstPage.getByRole("button", { name: "Marcar listas" }).nth(1).click();
      await firstPage.getByRole("button", { name: "Marcar entregadas" }).nth(1).click();
      await firstPage.getByRole("button", { name: "Marcar entregadas" }).nth(1).click();
      await expect(
        firstPage.getByText("Cupo de este celular para Galleta: 1 disponibles · 0 reservadas."),
      ).toBeVisible();
      await firstPage.goto("/inventario");
      await firstPage.getByLabel("Tipo de ajuste").selectOption("loss");
      await firstPage
        .getByLabel("Artículo", { exact: true })
        .nth(0)
        .selectOption({ label: "Galleta · unit" });
      await firstPage.getByLabel("Cantidad (unit)").fill("1");
      await firstPage.getByLabel("Motivo").fill("Unidad dañada");
      await firstPage.getByRole("button", { name: "Registrar ajuste" }).click();
      await expect(
        firstPage.getByText("Merma registrada. Las reservas y ventas no se cambiaron."),
      ).toBeVisible();
      await firstPage.goto("/ventas");
      await firstPage.getByRole("button", { name: /Ana/ }).click();
      await expect(firstPage.getByText(/Listas 3 · Entregadas 0/)).toBeVisible();
      await firstPage.goto("/inventario");
      await firstPage.getByLabel("Tipo de ajuste").selectOption("return");
      await firstPage
        .getByLabel("Artículo", { exact: true })
        .nth(0)
        .selectOption({ label: "Galleta · unit" });
      await firstPage
        .getByLabel("Producto entregado que volvió físicamente")
        .selectOption({ index: 1 });
      await firstPage.getByLabel("Cantidad (unit)").fill("1");
      await firstPage.getByLabel("Motivo").fill("Unidad devuelta físicamente");
      await firstPage.getByRole("button", { name: "Registrar ajuste" }).click();
      await expect(
        firstPage.getByText(
          "Devolución física registrada. No se generó un reembolso ni se repusieron ingredientes.",
        ),
      ).toBeVisible();
      await expect(
        firstPage.getByRole("article").filter({ hasText: "Galleta · saldo físico 1 unit" }),
      ).toBeVisible();
      await firstPage.screenshot({
        path: `.scratch/mvp-implementacion/evidence/31/reconexion-mesas-inventario-${test.info().project.name}-${firstReconnectOrder.replace("→", "-")}.png`,
        fullPage: true,
      });
    } finally {
      if (second) await second.close();
      await first.close();
    }
  });
