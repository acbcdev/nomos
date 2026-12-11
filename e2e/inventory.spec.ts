import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";

test("records a purchase by explicit package content without enabling Pedidos", async ({
  page,
  context,
}, testInfo) => {
  const email = `nomos-inventory-${randomUUID()}@example.test`,
    password = `Local-${randomUUID()}!`;
  await page.goto("/configuracion");
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña").fill(password);
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await page.getByLabel("Nombre del negocio").fill("Inventario modular");
  await page.getByRole("button", { name: "Crear negocio" }).click();
  await page.getByLabel("Nombre", { exact: true }).fill("Inventario modular");
  await page.getByLabel("Moneda de operación").selectOption("USD");
  await page.getByLabel("Formato regional").selectOption("en-US");
  await page.getByRole("checkbox", { name: /^Pedidos/ }).uncheck();
  await page.getByRole("checkbox", { name: /^Inventario/ }).check();
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText(/Configuración del negocio guardada/)).toBeVisible();
  await page.goto("/configuracion#dispositivos");
  await page.getByLabel("Nombre de este celular").fill("Simulador de inventario");
  await page.getByRole("button", { name: "Preparar turno en este celular" }).click();
  await page.getByLabel(`PIN local de ${email}`).fill("042681");
  await page.getByRole("button", { name: "Guardar PIN" }).click();
  await expect(
    page.getByRole("region", { name: "Dispositivos" }).getByRole("status"),
  ).toContainText("PIN guardado solo en este celular");
  await page.getByLabel("Entrar con PIN en este celular").fill("042681");
  await page.getByRole("button", { name: "Iniciar sesión local" }).click();
  await expect(page.getByText(`Sesión local: ${email}`)).toBeVisible();
  await page.goto("/inventario");
  await page.getByLabel("Nombre del ingrediente").fill("Harina");
  await page.getByRole("button", { name: "Añadir a Inventario" }).click();
  await expect(page.getByText("Harina", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "1 artículo por reponer" })).toBeVisible();
  await page.getByRole("button", { name: "Reponer Harina" }).click();
  const entry = page.getByRole("region", { name: "Registrar compra o entrada manual" });
  await expect(entry).toBeFocused();
  await expect(entry.getByLabel("Artículo").locator("option:checked")).toHaveText(
    "Harina · saldo 0 g",
  );
  await page.getByLabel("Contenido de cada paquete (opcional)").fill("1");
  await page.getByLabel("Unidad del contenido").selectOption("kg");
  await page.getByLabel("Guardar presentación frecuente").fill("Saco de 1 kg");
  await page.getByRole("button", { name: "Guardar presentación" }).click();
  await expect(page.getByText("Presentación guardada para reutilizar.")).toBeVisible();
  await page.getByLabel("Cantidad de paquetes").fill("2");
  await page.getByLabel("Presentación guardada").selectOption({ label: "Saco de 1 kg · 1 kg" });
  await page.getByLabel("Precio total de compra en unidades menores (opcional)").fill("3500");
  await page.getByRole("button", { name: "Guardar entrada" }).click();
  await expect(
    page.getByText("Entrada registrada; la cantidad se convirtió a la unidad base del artículo."),
  ).toBeVisible();
  await expect(page.getByText("Ingrediente · 2000 g")).toBeVisible();
  await expect(page.getByRole("heading", { name: "No hay artículos agotados" })).toBeVisible();
  await context.setOffline(true);
  await expect(page.getByText(/Sin conexión · cambios locales/)).toBeVisible();
  await page.getByLabel("Artículo").selectOption({ label: "Harina · saldo 2000 g" });
  await page.getByLabel("Cantidad de paquetes").fill("2");
  await page.getByLabel("Contenido de cada paquete (opcional)").fill("");
  await page.getByLabel("Precio total de compra en unidades menores (opcional)").fill("2500");
  await page.getByRole("button", { name: "Guardar entrada" }).click();
  await expect(page.getByText(/Entrada guardada en este celular/)).toBeVisible();
  await expect(page.getByText("2 paquete(s) · Pendiente de sincronizar")).toBeVisible();
  await context.setOffline(false);
  await page.goto("/configuracion");
  await page.getByRole("checkbox", { name: /^Inventario/ }).uncheck();
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "No se puede desactivar Inventario mientras este celular tiene 1 entrada(s) pendiente(s).",
  );
  await page.goto("/inventario");
  await page.reload();
  await expect(page.getByText("2 paquete(s) · Pendiente de sincronizar")).toBeVisible();
  await page.getByRole("button", { name: "Sincronizar ahora" }).click();
  await expect(
    page.getByText(
      "Sincronización manual terminada. Hay compras sin contenido conocido; no se inventó cantidad ni costo unitario.",
    ),
  ).toBeVisible();
  await expect(page.getByText("Ingrediente · 2000 g")).toBeVisible();
  if (testInfo.project.name === "chromium")
    await page.screenshot({
      path: ".scratch/mvp-implementacion/evidence/18/compra-con-contenido-explicito.png",
      fullPage: true,
    });
});
