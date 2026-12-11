import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";

test("estimates recipe cost from the latest explicit compatible purchase", async ({
  page,
}, testInfo) => {
  const email = `nomos-cost-${randomUUID()}@example.test`,
    password = `Local-${randomUUID()}!`;
  await page.goto("/configuracion");
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña").fill(password);
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await page.getByLabel("Nombre del negocio").fill("Costo estimado");
  await page.getByRole("button", { name: "Crear negocio" }).click();
  await page.getByLabel("Nombre", { exact: true }).fill("Costo estimado");
  await page.getByLabel("Moneda de operación").selectOption("USD");
  await page.getByLabel("Formato regional").selectOption("en-US");
  await page.getByRole("checkbox", { name: /^Pedidos/ }).uncheck();
  const inventory = page.getByRole("checkbox", { name: /^Inventario/ });
  await inventory.check();
  await page.getByRole("checkbox", { name: /^Notas/ }).check();
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText(/Configuración del negocio guardada/)).toBeVisible();
  await expect(inventory).toBeChecked();
  await page.getByLabel("Consultar costos").check();
  await expect(page.getByLabel("Consultar costos")).toBeChecked();
  await page.goto("/configuracion#dispositivos");
  await page.getByLabel("Nombre de este celular").fill("Simulador de costos");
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
  await page.getByLabel("Artículo").selectOption({ label: "Harina · saldo 0 g" });
  await page.getByLabel("Cantidad de paquetes").fill("2");
  await page.getByLabel("Contenido de cada paquete (opcional)").fill("1");
  await page.getByLabel("Unidad del contenido").selectOption("kg");
  await page.getByLabel("Precio total de compra en unidades menores (opcional)").fill("3500");
  await page.getByRole("button", { name: "Guardar entrada" }).click();
  await expect(
    page.getByText("Entrada registrada; la cantidad se convirtió a la unidad base del artículo."),
  ).toBeVisible();
  await page.goto("/notas");
  await page.getByLabel("Nombre de la receta").fill("Masa");
  await page
    .getByLabel("Ingrediente conocido (selección explícita)")
    .selectOption({ label: "Harina" });
  await page.getByLabel("Cantidad", { exact: true }).fill("100");
  await page.getByRole("button", { name: "Guardar receta" }).click();
  await expect(page.getByText(/Elaboración estimada:/)).toContainText("$1.75");
  await expect(page.getByText(/Última compra/)).toBeVisible();
  if (testInfo.project.name === "chromium")
    await page.screenshot({
      path: ".scratch/mvp-implementacion/evidence/21/costo-estimado-compra-reciente.png",
      fullPage: true,
    });
});
