import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";

test("controls finished product stock through a simulated device shift", async ({
  page,
  context,
}) => {
  const email = `nomos-controlled-${randomUUID()}@example.test`,
    password = `Local-${randomUUID()}!`;
  await page.goto("/configuracion");
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña").fill(password);
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await page.getByLabel("Nombre del negocio").fill("Producto con cupo");
  await page.getByRole("button", { name: "Crear negocio" }).click();
  await page.getByLabel("Nombre", { exact: true }).fill("Producto con cupo");
  await page.getByLabel("Moneda de operación").selectOption("USD");
  await page.getByLabel("Formato regional").selectOption("en-US");
  await page.getByRole("checkbox", { name: /^Inventario/ }).check();
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText(/Configuración del negocio guardada/)).toBeVisible();
  await page.getByLabel("Producto").fill("Café");
  await page.getByLabel("Precio de venta (USD)").fill("1.25");
  await page.getByLabel("Cómo se vende").selectOption("quantity");
  await page.getByRole("button", { name: "Guardar producto" }).click();
  await page.goto("/configuracion#dispositivos");
  await page.getByLabel("Nombre de este celular").fill("Simulador de mostrador");
  await page.getByRole("button", { name: "Preparar turno en este celular" }).click();
  await page.getByLabel(`PIN local de ${email}`).fill("042681");
  await page.getByRole("button", { name: "Guardar PIN" }).click();
  await expect(
    page.getByText("PIN guardado solo en este celular. Se almacenó un verificador, no el PIN."),
  ).toBeVisible();
  await page.getByLabel("Entrar con PIN en este celular").fill("042681");
  await page.getByRole("button", { name: "Iniciar sesión local" }).click();
  await expect(page.getByText(`Sesión local: ${email}`)).toBeVisible();
  await page.goto("/viabilidad/sync");
  await page.getByRole("button", { name: /Sincronizar ahora/ }).click();
  await expect(page.getByText(/Sincronización completada/)).toBeVisible();
  await page.goto("/inventario");
  await page.getByLabel("Tipo", { exact: true }).selectOption("product");
  await page.getByLabel("Producto terminado").selectOption({ label: "Café" });
  await page.getByRole("button", { name: "Añadir a Inventario" }).click();
  await expect(page.getByText("Producto terminado · 0 unit", { exact: true })).toBeVisible();
  await page.getByLabel("Artículo").selectOption({ label: "Café · saldo 0 unit" });
  await page.getByLabel("Tipo de entrada").selectOption("manual_entry");
  await page.getByLabel("Cantidad recibida").fill("2");
  await page.getByRole("button", { name: "Guardar entrada" }).click();
  await expect(
    page.getByText("Entrada registrada; la cantidad se convirtió a la unidad base del artículo."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Repartir por partes iguales" }).click();
  await expect(page.getByText(/Cupos guardados|Cupo repartido por partes iguales/)).toBeVisible();
  await page.goto("/ventas");
  await page.getByLabel("Fondo inicial (USD)").fill("20.00");
  await page.getByRole("button", { name: "Abrir caja" }).click();
  await page.getByLabel("Nombre de la cuenta").fill("Ana");
  await page.getByRole("button", { name: "Abrir cuenta" }).click();
  await page.getByRole("button", { name: /^Café/ }).click();
  await page.getByLabel("Cantidad de Café").fill("2");
  await page.getByLabel("Estado del producto").selectOption("pending");
  await page.getByRole("button", { name: "Añadir producto" }).click();
  await expect(
    page.getByText("Cupo de este celular para Café: 0 disponibles · 2 reservadas."),
  ).toBeVisible();
  await page.getByLabel("Cantidad del movimiento").fill("2");
  await page.getByRole("button", { name: "Marcar listas" }).click();
  await page.getByRole("button", { name: "Marcar entregadas" }).click();
  await expect(
    page.getByText("Cupo de este celular para Café: 0 disponibles · 0 reservadas."),
  ).toBeVisible();
  await context.setOffline(true);
  await expect(page.getByText(/Sin conexión · cambios locales/)).toBeVisible();
  await page.getByLabel("Cantidad de Café").fill("1");
  await expect(page.getByRole("button", { name: "Añadir producto" })).toBeDisabled();
  await page.screenshot({
    path: ".scratch/mvp-implementacion/evidence/22/cupo-agotado-simulador.png",
    fullPage: true,
  });
});
