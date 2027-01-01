import { expect, goOffline, reconnect, test } from "./fixtures/business";

test("guarda un apunte sin conexión y estima una receta con la última compra", async ({
  page,
  business,
}) => {
  const coffee = await business.apply("inventory.item", {
    name: "Café",
    kind: "ingredient",
    unit: "g",
  });
  await business.apply("inventory.entry", {
    inventory_item_id: coffee,
    type: "purchase",
    quantity: 500,
    cost: 30_000,
  });
  await business.enter(page);
  await page.goto("/notas");
  await goOffline(page);

  await page.getByRole("button", { name: "Nuevo apunte" }).click();
  await page.getByLabel("Título").fill("Cierre");
  await page.getByLabel("Contenido").fill("Apagar la máquina");
  await page.getByRole("button", { name: "Guardar apunte" }).click();
  await expect(page.getByRole("button", { name: /^Cierre/ })).toBeVisible();

  await page.getByRole("button", { name: "Nueva receta" }).click();
  await page.getByLabel("Nombre de la receta").fill("Espresso");
  await page.getByLabel("Del inventario").selectOption({ label: "Café" });
  await page.getByLabel("Cantidad").fill("18");
  await page.getByRole("button", { name: "Guardar receta" }).click();
  await expect(page.getByText(/Elaboración estimada/)).toContainText("$ 1.080");

  await reconnect(page);
  await page.getByRole("button", { name: "Editar nueva versión" }).click();
  await page.getByLabel("Cantidad").fill("20");
  await page.getByRole("button", { name: "Guardar receta" }).click();
  await expect(page.getByRole("button", { name: /^Espresso · v2.*\$ 1.200/ })).toBeVisible();
  await reconnect(page);
  await expect.poll(() => business.rows("notes")).toMatchObject([{ name: "Cierre" }]);
  await expect.poll(() => business.rows("recipes")).toHaveLength(2);
});

test("un producto con receta descuenta sus ingredientes al venderse", async ({
  page,
  business,
}) => {
  const { apply } = business;
  const coffee = await apply("inventory.item", { name: "Café", kind: "ingredient", unit: "g" });
  await apply("inventory.entry", { inventory_item_id: coffee, type: "entry", quantity: 100 });
  const recipe = await apply("recipe.save", {
    name: "Espresso",
    yield_quantity: 1,
    yield_unit: "unit",
    ingredients: [{ name: "Café", quantity: 18, unit: "g", inventory_item_id: coffee }],
  });
  const product = await apply("product.save", {
    name: "Espresso",
    price: 4000,
    sale_mode: "quantity",
  });
  await apply("product.recipe", { product_id: product, recipe_id: recipe });
  await apply("cash.open", { opening_amount: 0 });
  await business.enter(page);
  await page.goto("/ventas");
  await page.getByRole("button", { name: "Venta directa" }).click();
  await page.getByRole("button", { name: "Agregar Espresso" }).click();
  await page.getByRole("button", { name: /^Cobrar 1/ }).click();
  const charge = page.getByRole("dialog");
  await charge.getByRole("button", { name: "Exacto" }).click();
  await charge.getByRole("button", { name: /^Cobrar/ }).click();
  await expect(page.getByRole("button", { name: "Caja · $ 4.000" })).toBeVisible();
  await reconnect(page);
  await page.goto("/inventario");
  await expect(page.getByRole("button", { name: "Café 82 g" })).toBeVisible();
});
