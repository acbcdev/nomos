import { expect, test } from "@playwright/test";

test("inicia Nomos en español desde su entrada pública", async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto("/");

  await expect(page).toHaveTitle("Nomos");
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await expect(page.getByRole("heading", { level: 1, name: "Entra a tu negocio" })).toBeVisible();
  await expect(page.getByRole("main")).toBeVisible();
  expect(errors).toEqual([]);

  await page.screenshot({ path: testInfo.outputPath("entrada.png"), fullPage: true });
});
