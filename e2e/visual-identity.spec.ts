import { expect, test } from "@playwright/test";

test("Inicio se adapta a celular, tablet y escritorio y conserva el salto al contenido", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  for (const width of [320, 390, 820, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.getByRole("heading", { level: 1, name: "Inicio" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
    if (testInfo.project.name === "chromium")
      await page.screenshot({ path: testInfo.outputPath(`inicio-${width}.png`), fullPage: true });
  }
  const skip = page.getByRole("link", { name: "Ir al contenido" });
  await skip.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
});
