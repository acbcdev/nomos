import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";

test("links an existing expense and inventory entry without creating either again", async ({
  page,
}, testInfo) => {
  const email = `nomos-link-${randomUUID()}@example.test`,
    password = `Local-${randomUUID()}!`;
  await page.goto("/configuracion");
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña").fill(password);
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await page.getByLabel("Nombre del negocio").fill("Compra vinculada");
  await page.getByRole("button", { name: "Crear negocio" }).click();
  await page.getByLabel("Nombre", { exact: true }).fill("Compra vinculada");
  await page.getByLabel("Moneda de operación").selectOption("USD");
  await page.getByLabel("Formato regional").selectOption("en-US");
  await page.getByRole("checkbox", { name: /^Pedidos/ }).uncheck();
  await page.getByRole("checkbox", { name: /^Inventario/ }).check();
  await page.getByRole("checkbox", { name: /^Gastos/ }).check();
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText(/Configuración del negocio guardada/)).toBeVisible();
  await page.goto("/configuracion#dispositivos");
  await page.getByLabel("Nombre de este celular").fill("Simulador compra");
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
  await page.getByLabel("Artículo").selectOption({ label: "Harina · saldo 0 g" });
  await page.getByLabel("Cantidad de paquetes").fill("2");
  await page.getByLabel("Contenido de cada paquete (opcional)").fill("1");
  await page.getByLabel("Unidad del contenido").selectOption("kg");
  await page.getByRole("button", { name: "Guardar entrada" }).click();
  await expect(
    page.getByText("Entrada registrada; la cantidad se convirtió a la unidad base del artículo."),
  ).toBeVisible();
  await page.goto("/gastos");
  await page.getByLabel("Importe (USD)").fill("35.00");
  await page.getByLabel("Concepto").fill("Compra de harina");
  await page.getByRole("button", { name: "Guardar gasto" }).click();
  await expect(page.getByText("Gasto registrado.")).toBeVisible();
  await page.getByLabel("Entrada de Inventario").selectOption({ index: 1 });
  await page.getByLabel("Gasto").selectOption({ index: 1 });
  await page.getByRole("button", { name: "Vincular registros" }).click();
  await expect(page.getByText(/Gasto y entrada vinculados/)).toBeVisible();
  await expect(page.getByText(/Compra de harina ↔ Harina/)).toBeVisible();
  if (testInfo.project.name === "chromium")
    await page.screenshot({
      path: ".scratch/mvp-implementacion/evidence/19/gasto-entrada-vinculados.png",
      fullPage: true,
    });
});
