import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";

test("links and consumes a saved recipe after Notes is disabled", async ({ page }) => {
  const email = `nomos-recipe-consumption-${randomUUID()}@example.test`,
    password = `Local-${randomUUID()}!`;
  await page.goto("/configuracion");
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña").fill(password);
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await page.getByLabel("Nombre del negocio").fill("Café por receta");
  await page.getByRole("button", { name: "Crear negocio" }).click();
  await page.getByLabel("Nombre", { exact: true }).fill("Café por receta");
  await page.getByLabel("Moneda de operación").selectOption("USD");
  await page.getByLabel("Formato regional").selectOption("en-US");
  await page.getByRole("checkbox", { name: /^Inventario/ }).check();
  await page.getByRole("checkbox", { name: /^Notas/ }).check();
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText(/Configuración del negocio guardada/)).toBeVisible();
  await page.getByLabel("Producto").fill("Café");
  const productPrice = page.getByLabel("Precio de venta (USD)");
  await productPrice.fill("1.25");
  await expect(productPrice).toHaveValue("1.25");
  await productPrice.press("Tab");
  await page.getByLabel("Cómo se vende").selectOption("quantity");
  await page.getByRole("button", { name: "Guardar producto" }).click();
  await expect(
    page.getByText("Producto guardado. Su precio queda visible en el catálogo."),
  ).toBeVisible();
  await page.goto("/configuracion#dispositivos");
  await page.getByLabel("Nombre de este celular").fill("Simulador de cocina");
  await page.getByRole("button", { name: "Preparar turno en este celular" }).click();
  const setupPin = page.getByLabel(`PIN local de ${email}`);
  await setupPin.pressSequentially("042681");
  await expect(setupPin).toHaveValue("042681");
  await setupPin.press("Tab");
  await page.getByRole("button", { name: "Guardar PIN" }).click();
  await expect(
    page.getByText("PIN guardado solo en este celular. Se almacenó un verificador, no el PIN."),
  ).toBeVisible();
  const loginPin = page.getByLabel("Entrar con PIN en este celular");
  await loginPin.pressSequentially("042681");
  await expect(loginPin).toHaveValue("042681");
  await loginPin.press("Tab");
  await page.getByRole("button", { name: "Iniciar sesión local" }).click();
  await expect(page.getByText(`Sesión local: ${email}`)).toBeVisible();
  await page.goto("/viabilidad/sync");
  await page.getByRole("button", { name: /Sincronizar ahora/ }).click();
  await expect(page.getByText(/Sincronización completada/)).toBeVisible();
  await page.goto("/inventario");
  const ingredientName = page.getByLabel("Nombre del ingrediente");
  await ingredientName.fill("Harina");
  await expect(ingredientName).toHaveValue("Harina");
  await ingredientName.press("Tab");
  await page.getByRole("button", { name: "Añadir a Inventario" }).click();
  await expect(
    page.getByText(
      "Artículo incorporado a Inventario. Su catálogo sigue sin control de existencias hasta configurarlo aquí.",
    ),
  ).toBeVisible();
  await expect(page.getByText("Harina", { exact: true })).toBeVisible();
  await page.getByLabel("Artículo").selectOption({ label: "Harina · saldo 0 g" });
  await page.getByLabel("Tipo de entrada").selectOption("manual_entry");
  await page.getByLabel("Cantidad recibida").fill("100");
  await page.getByLabel("Unidad", { exact: true }).selectOption("g");
  await page.getByRole("button", { name: "Guardar entrada" }).click();
  await expect(
    page.getByText("Entrada registrada; la cantidad se convirtió a la unidad base del artículo."),
  ).toBeVisible();
  await page.goto("/notas");
  await page.getByLabel("Nombre de la receta").fill("Base de tres cafés");
  await page.getByLabel("Cantidad resultante (opcional)").fill("3");
  await page.getByLabel("Unidad del resultado").fill("unit");
  await page
    .getByLabel("Ingrediente conocido (selección explícita)")
    .selectOption({ label: "Harina" });
  await page.getByLabel("Cantidad", { exact: true }).fill("100");
  await page.getByLabel("Unidad", { exact: true }).fill("g");
  await page.getByRole("button", { name: "Guardar receta" }).click();
  await expect(page.getByText(/Receta guardada como referencia/)).toBeVisible();
  await page.goto("/inventario");
  await page
    .getByLabel("Receta para Café")
    .selectOption({ label: "Base de tres cafés · 3 unit · v1" });
  await page.getByRole("button", { name: "Guardar vínculo" }).click();
  await expect(
    page.getByText(
      "Vínculo de receta guardado. Los próximos pedidos conservarán esta versión al sincronizarse.",
    ),
  ).toBeVisible();
  await page.goto("/viabilidad/sync");
  await page.getByRole("button", { name: /Sincronizar ahora/ }).click();
  await expect(page.getByText(/Sincronización completada/)).toBeVisible();
  await page.goto("/configuracion");
  await page.getByRole("checkbox", { name: /^Notas/ }).uncheck();
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText(/Configuración del negocio guardada/)).toBeVisible();
  await page.goto("/viabilidad/sync");
  await page.getByRole("button", { name: /Sincronizar ahora/ }).click();
  await expect(page.getByText(/Sincronización completada/)).toBeVisible();
  await page.goto("/inventario");
  await expect(
    page.getByRole("article").filter({ hasText: "Café · Base de tres cafés v1" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Repartir por partes iguales" }).click();
  await expect(page.getByText(/Cupo repartido por partes iguales/)).toBeVisible();
  await page.goto("/ventas");
  const openingCash = page.getByLabel("Fondo inicial (USD)");
  await openingCash.fill("20.00");
  await expect(openingCash).toHaveValue("20.00");
  await openingCash.press("Tab");
  await page.getByRole("button", { name: "Abrir caja" }).click();
  await expect(
    page.getByText(
      "Caja abierta para los celulares seleccionados. Cada uno sincroniza antes de operar sin conexión.",
    ),
  ).toBeVisible();
  await page.getByLabel("Nombre de la cuenta").fill("Ana");
  await page.getByRole("button", { name: "Abrir cuenta" }).click();
  await page.getByRole("button", { name: /^Café/ }).click();
  const saleQuantity = page.getByLabel("Cantidad de Café");
  await saleQuantity.fill("3");
  await expect(saleQuantity).toHaveValue("3");
  await saleQuantity.press("Tab");
  await page.getByLabel("Estado del producto").selectOption("pending");
  await page.getByRole("button", { name: "Añadir producto" }).click();
  await expect(
    page.getByText("Cupo de este celular para Café: 0 disponibles · 3 reservadas."),
  ).toBeVisible();
  const movementQuantity = page.getByLabel("Cantidad del movimiento");
  await movementQuantity.fill("1");
  await expect(movementQuantity).toHaveValue("1");
  await movementQuantity.press("Tab");
  for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "Marcar listas" }).click();
  await expect(
    page.getByText("Cupo de este celular para Café: 0 disponibles · 0 reservadas."),
  ).toBeVisible();
  await expect(page.getByText(/Listas 3 · Entregadas 0/)).toBeVisible();
  await page.screenshot({
    path: ".scratch/mvp-implementacion/evidence/23/receta-consumida-en-simulador.png",
    fullPage: true,
  });
});
