import { expect, test } from "./fixtures/business";

const screens = [
  ["/", "Inicio"],
  ["/ventas", "Mesas"],
  ["/encargos", "Encargos"],
  ["/inventario", "Inventario"],
  ["/gastos", "Gastos"],
  ["/notas", "Notas"],
  ["/configuracion", "Configuración"],
] as const;

test("todas las pantallas caben desde 320 px y se llega a ellas por el menú", async ({
  page,
  business,
}) => {
  const errors: string[] = [];
  page.on("pageerror", ({ message }) => errors.push(message));
  await business.enter(page);
  for (const [path, title] of screens) {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.getByRole("navigation").getByRole("link", { name: title, exact: true }).click();
    await expect(page).toHaveURL(path);
    for (const width of [320, 390, 820, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
        `${path} a ${width} px`,
      ).toBeLessThanOrEqual(width);
    }
  }
  expect(errors).toEqual([]);
});

test("el menú del celular se cierra con Escape y el salto lleva al contenido", async ({
  page,
  business,
}) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await business.enter(page);
  const trigger = page.getByRole("button", { name: "Abrir navegación" });
  await trigger.click();
  await expect(page.getByRole("dialog", { name: "Navegación" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Navegación" })).toBeHidden();
  await expect(trigger).toBeFocused();
  await page.getByRole("link", { name: "Ir al contenido" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
});
