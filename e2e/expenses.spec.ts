import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";

test("saves an expense and receipt offline, reopens it, then syncs once", async ({
  page,
  context,
}, testInfo) => {
  const email = `nomos-expense-${randomUUID()}@example.test`,
    password = `Local-${randomUUID()}!`;
  await page.goto("/configuracion");
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña").fill(password);
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await page.getByLabel("Nombre del negocio").fill("Gastos offline");
  await page.getByRole("button", { name: "Crear negocio" }).click();
  await page.getByLabel("Nombre", { exact: true }).fill("Gastos offline");
  await page.getByLabel("Moneda de operación").selectOption("USD");
  await page.getByLabel("Formato regional").selectOption("en-US");
  await page.getByRole("checkbox", { name: /^Pedidos/ }).uncheck();
  await page.getByRole("checkbox", { name: /^Gastos/ }).check();
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText(/Configuración del negocio guardada/)).toBeVisible();
  await page.goto("/configuracion#dispositivos");
  await page.getByLabel("Nombre de este celular").fill("Simulador de gastos");
  await page.getByRole("button", { name: "Preparar turno en este celular" }).click();
  await page.getByLabel(`PIN local de ${email}`).fill("042681");
  await page.getByRole("button", { name: "Guardar PIN" }).click();
  await expect(
    page.getByRole("region", { name: "Dispositivos" }).getByRole("status"),
  ).toContainText("PIN guardado solo en este celular");
  await page.getByLabel("Entrar con PIN en este celular").fill("042681");
  await page.getByRole("button", { name: "Iniciar sesión local" }).click();
  await expect(page.getByText(`Sesión local: ${email}`)).toBeVisible();
  await page.goto("/gastos");
  await expect(page.getByRole("heading", { name: "Registrar gasto" })).toBeVisible();
  await context.setOffline(true);
  await expect(page.getByText("Sin conexión", { exact: false })).toBeVisible();
  await page.getByLabel("Importe (USD)").fill("12.50");
  await page.getByLabel("Concepto").fill("Harina");
  await page.getByLabel("Comprobante (opcional)").setInputFiles({
    name: "recibo.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4 evidencia sintética"),
  });
  await page.getByRole("button", { name: "Guardar gasto" }).click();
  await expect(page.getByText(/Gasto guardado en este celular/)).toBeVisible();
  await context.setOffline(false);
  await page.reload();
  await expect(page.getByText("Harina")).toBeVisible();
  await expect(page.getByText(/Comprobante guardado localmente/)).toBeVisible();
  await page.getByRole("button", { name: "Sincronizar ahora" }).click();
  await expect(page.getByText("Sincronización manual terminada.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Historial sincronizado" })).toBeVisible();
  await expect(page.getByText("Harina")).toBeVisible();
  if (testInfo.project.name === "chromium")
    await page.screenshot({
      path: ".scratch/mvp-implementacion/evidence/17/gastos-sincronizados-simulador.png",
      fullPage: true,
    });
});
