import { expect, test } from "@playwright/test";

test("inicia Nomos en español desde su entrada pública", async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  // The public entry must load without a local Supabase instance or a guest session.
  await page.route("**/auth/v1/signup", (route) =>
    route.fulfill({
      status: route.request().method() === "OPTIONS" ? 204 : 400,
      headers: {
        "access-control-allow-origin": "*",
        "access-control-allow-methods": "POST, OPTIONS",
        "access-control-allow-headers": "*",
      },
      json: { code: "anonymous_provider_disabled", msg: "No hay sesión de prueba." },
    }),
  );
  await page.goto("/");

  await expect(page).toHaveTitle("Nomos");
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await expect(page.getByRole("heading", { level: 1, name: "Inicio" })).toBeVisible();
  await expect(page.getByRole("main")).toBeVisible();
  expect(errors).toEqual([]);

  await page.screenshot({ path: testInfo.outputPath("inicio.png"), fullPage: true });
});
