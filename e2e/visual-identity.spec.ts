import { expect, test } from "@playwright/test";
import { mkdir } from "node:fs/promises";

const evidence = ".scratch/mvp-implementacion/evidence/02";

test("la muestra se adapta a celular, tablet y escritorio sin ocultar contenido", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  for (const width of [320, 390, 820, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.getByRole("heading", { name: "Productos de ejemplo" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    const product = await page
      .getByRole("button", { name: "Café de la casa", exact: true })
      .boundingBox();
    expect(product!.height).toBeGreaterThanOrEqual(220);
    for (const control of await page.locator("button, input").all()) {
      const bounds = await control.boundingBox();
      if (bounds) {
        expect(bounds.height).toBeGreaterThanOrEqual(44);
        expect(bounds.width).toBeGreaterThanOrEqual(44);
      }
    }
    if (testInfo.project.name === "chromium") {
      await mkdir(evidence, { recursive: true });
      await page.screenshot({
        path: `${evidence}/viewport-${width}.png`,
        fullPage: true,
        animations: "disabled",
      });
    }
  }
  await page.getByRole("button", { name: "Bebidas", exact: true }).click();
  await expect(page.getByRole("button", { name: "Pan del día", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Té de hierbas", exact: true }).click();
  await expect(page.getByRole("button", { name: "Té de hierbas", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByText("$ 12.000", { exact: true })).toBeVisible();
});

test("el acento mantiene la acción, selección y foco; el diálogo conserva acceso por teclado", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  const trigger = page.getByRole("button", { name: "Revisar muestra" });
  for (const name of ["Lavanda", "Rosa", "Menta"]) {
    const accent = page.getByRole("button", { name, exact: true });
    await accent.click();
    await expect(accent).toHaveAttribute("aria-pressed", "true");
    const color = {
      Lavanda: "rgb(216, 210, 237)",
      Rosa: "rgb(235, 211, 217)",
      Menta: "rgb(197, 232, 216)",
    }[name]!;
    await expect(accent).toHaveCSS("background-color", color);
    await expect(trigger).toHaveCSS("background-color", color);
    const ink = await trigger.evaluate((node) => getComputedStyle(node).color);
    expect(contrast(ink, color)).toBeGreaterThanOrEqual(4.5);
    await trigger.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Detalle de la muestra" });
    await expect(dialog).toBeVisible();
    await expect(page.getByRole("button", { name: "Cerrar", exact: true })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Cerrar", exact: true })).toBeFocused();
    if (testInfo.project.name === "chromium")
      await page.screenshot({
        path: `${evidence}/dialog-${name.toLowerCase()}.png`,
        animations: "disabled",
      });
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Shift+Tab");
    expect(await trigger.evaluate((node) => getComputedStyle(node).outlineStyle)).toBe("solid");
  }
});

test("expone validación, éxito, carga, error recuperable y bloqueo sin prometer guardado", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Aplicar a la muestra" }).click();
  await expect(page.getByLabel("Etiqueta de la muestra")).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByText("Escribe una etiqueta para la muestra.")).toBeVisible();
  if (testInfo.project.name === "chromium")
    await page.screenshot({
      path: `${evidence}/form-invalid.png`,
      fullPage: true,
      animations: "disabled",
    });
  await page
    .getByLabel("Etiqueta de la muestra")
    .fill("Mostrador de ejemplo con una etiqueta larga para revisar la composición");
  await page.getByRole("button", { name: "Aplicar a la muestra" }).click();
  await expect(page.getByText("Etiqueta aplicada a la muestra.")).toBeVisible();
  await expect(page.getByRole("heading", { name: /^Mostrador de ejemplo/ })).toBeVisible();
  for (const state of ["Carga", "Error", "Bloqueo"]) {
    await page.getByRole("button", { name: state, exact: true }).click();
    if (state === "Carga")
      await expect(page.getByRole("button", { name: "Cargando muestra…" })).toBeDisabled();
    if (state === "Error")
      await expect(page.getByText("No se pudo cargar la muestra")).toBeVisible();
    if (state === "Bloqueo")
      await expect(page.getByRole("button", { name: "Acción no disponible" })).toBeDisabled();
    if (testInfo.project.name === "chromium")
      await page.screenshot({
        path: `${evidence}/state-${state.toLowerCase()}.png`,
        fullPage: true,
        animations: "disabled",
      });
  }
  await page.getByRole("button", { name: "Error", exact: true }).click();
  await page.getByRole("button", { name: "Reintentar muestra" }).click();
  await expect(page.getByText("Muestra lista para explorar")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Cuenta de ejemplo" })).toBeVisible();
});

function contrast(first: string, second: string) {
  function luminance(color: string) {
    const channels = color
      .match(/\d+/g)!
      .slice(0, 3)
      .map(Number)
      .map((value) => {
        const channel = value / 255;
        return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
      });
    return channels[0]! * 0.2126 + channels[1]! * 0.7152 + channels[2]! * 0.0722;
  }
  const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (light! + 0.05) / (dark! + 0.05);
}
