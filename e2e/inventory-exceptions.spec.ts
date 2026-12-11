import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";

test("records authorized inventory differences and a physical return through a simulator", async ({
  page,
}) => {
  const email = `nomos-inventory-exceptions-${randomUUID()}@example.test`,
    password = `Local-${randomUUID()}!`;
  await page.goto("/configuracion");
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña").fill(password);
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await page.getByLabel("Nombre del negocio").fill("Ajustes físicos");
  await page.getByRole("button", { name: "Crear negocio" }).click();
  await page.getByLabel("Nombre", { exact: true }).fill("Ajustes físicos");
  await page.getByLabel("Moneda de operación").selectOption("USD");
  await page.getByLabel("Formato regional").selectOption("en-US");
  await page.getByRole("checkbox", { name: /^Inventario/ }).check();
  await page.getByRole("checkbox", { name: /^Gastos/ }).check();
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText(/Configuración del negocio guardada/)).toBeVisible();
  await page.getByLabel("Producto").fill("Café");
  await page.getByLabel("Precio de venta (USD)").fill("1.25");
  await page.getByLabel("Cómo se vende").selectOption("quantity");
  await page.getByRole("button", { name: "Guardar producto" }).click();
  await page.getByRole("checkbox", { name: "Registrar mermas y devoluciones físicas" }).check();
  await expect(page.getByText("Permiso actualizado.")).toBeVisible();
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
  await page
    .getByLabel("Artículo", { exact: true })
    .nth(1)
    .selectOption({ label: "Café · saldo 0 unit" });
  await page.getByLabel("Cantidad de paquetes").fill("1");
  await page.getByLabel("Contenido de cada paquete (opcional)").fill("2");
  await page.getByLabel("Unidad del contenido").selectOption("unit");
  await page.getByLabel("Precio total de compra en unidades menores (opcional)").fill("250");
  await page.getByRole("button", { name: "Guardar entrada" }).click();
  await expect(page.getByText(/Entrada registrada/)).toBeVisible();
  await page.getByRole("button", { name: "Repartir por partes iguales" }).click();
  await expect(page.getByText(/Cupo repartido/)).toBeVisible();
  await page.goto("/gastos");
  await page.getByLabel("Importe (USD)").fill("2.50");
  await page.getByLabel("Concepto").fill("Compra de café");
  await page.getByRole("button", { name: "Guardar gasto" }).click();
  await expect(page.getByText("Gasto registrado.")).toBeVisible();
  await page.goto("/inventario");
  await page.getByLabel("Gasto").selectOption({ index: 1 });
  await page.getByLabel("Entrada de Inventario").selectOption({ index: 1 });
  await page.getByRole("button", { name: "Vincular registros existentes" }).click();
  await expect(
    page.getByText("Gasto y entrada vinculados; ningún registro ni movimiento de caja se duplicó."),
  ).toBeVisible();
  await page.getByLabel("Tipo de ajuste").selectOption("surplus");
  await page.getByLabel("Artículo", { exact: true }).nth(0).selectOption({ label: "Café · unit" });
  await page.getByLabel("Cantidad (unit)").fill("1");
  await page.getByLabel("Motivo").fill("Conteo físico superior al saldo");
  await page.getByRole("button", { name: "Registrar ajuste" }).click();
  await expect(
    page.getByText("Sobrante físico conciliado con el cupo de este celular y las existencias."),
  ).toBeVisible();
  await page.getByLabel("Tipo de ajuste").selectOption("loss");
  await page.getByLabel("Artículo", { exact: true }).nth(0).selectOption({ label: "Café · unit" });
  await page.getByLabel("Cantidad (unit)").fill("1");
  await page.getByLabel("Motivo").fill("Botella dañada");
  await page.getByRole("button", { name: "Registrar ajuste" }).click();
  await expect(
    page.getByText("Merma registrada. Las reservas y ventas no se cambiaron."),
  ).toBeVisible();
  await page.goto("/ventas");
  await page.getByLabel("Fondo inicial (USD)").fill("20.00");
  await page.getByRole("button", { name: "Abrir caja" }).click();
  await page.getByLabel("Nombre de la cuenta").fill("Ana");
  await page.getByRole("button", { name: "Abrir cuenta" }).click();
  await page.getByRole("button", { name: /^Café/ }).click();
  await page.getByLabel("Cantidad de Café").fill("1");
  await page.getByLabel("Estado del producto").selectOption("delivered");
  await page.getByRole("button", { name: "Añadir producto" }).click();
  await page.goto("/inventario");
  await page.getByLabel("Tipo de ajuste").selectOption("return");
  await page.getByLabel("Artículo", { exact: true }).nth(0).selectOption({ label: "Café · unit" });
  await page.getByLabel("Producto entregado que volvió físicamente").selectOption({ index: 1 });
  await page.getByLabel("Cantidad (unit)").fill("1");
  await page.getByLabel("Motivo").fill("Botella devuelta");
  await page.getByRole("button", { name: "Registrar ajuste" }).click();
  await expect(
    page.getByText(
      "Devolución física registrada. No se generó un reembolso ni se repusieron ingredientes.",
    ),
  ).toBeVisible();
  await page.screenshot({
    path: ".scratch/mvp-implementacion/evidence/24/merma-y-devolucion-simulador.png",
    fullPage: true,
  });
});
