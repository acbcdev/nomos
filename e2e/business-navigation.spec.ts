import { expect, test } from "@playwright/test";

test("el marco real agrupa los destinos del negocio y mantiene los atajos móviles", async ({
  page,
  context,
  isMobile,
}) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 700 });
  const errors: string[] = [];
  // No backend session is needed: the business comes from the local authorization.
  await page.route("**/auth/v1/signup", (route) =>
    route.fulfill({
      status: route.request().method() === "OPTIONS" ? 204 : 400,
      headers: {
        "access-control-allow-origin": "*",
        "access-control-allow-methods": "POST, OPTIONS",
        "access-control-allow-headers": "*",
      },
      json: { code: "anonymous_provider_disabled", msg: "La prueba usa autorización local." },
    }),
  );
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/navigation-fixture", (route) =>
    route.fulfill({ contentType: "text/html", body: "<title>Fixture de navegación</title>" }),
  );
  await page.goto("/navigation-fixture");
  await page.evaluate(async () => {
    const businessId = "00000000-0000-4000-8000-000000000001";
    const personId = "00000000-0000-4000-8000-000000000002";
    const deviceId = "nomos-navegacion-test";
    localStorage.setItem("nomos-sync-device-id", deviceId);
    localStorage.setItem(`nomos-local-session:${businessId}`, personId);
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open("nomos-device-access", 10);
      open.onupgradeneeded = () => {
        open.result.createObjectStore("authorizations", { keyPath: "businessId" });
        open.result.createObjectStore("pins", { keyPath: "userId" });
      };
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result;
        const tx = db.transaction("authorizations", "readwrite");
        tx.objectStore("authorizations").put({
          businessId,
          deviceId,
          name: "Mostrador",
          expiresAt: Date.now() + 60 * 60 * 1000,
          authorizedUsers: [
            {
              id: personId,
              email: "camila@example.test",
              permissions: { "orders.write": true, "tables.write": true, "inventory.write": true },
            },
          ],
          snapshot: {
            business: {
              id: businessId,
              name: "Café Laurel",
              enabled_modules: ["pedidos", "mesas", "inventario", "gastos"],
              locale: "es-CO",
              time_zone: "America/Bogota",
            },
          },
        });
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => reject(tx.error);
      };
    });
  });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Inicio");

  const trigger = page.getByRole("button", { name: "Abrir navegación" });
  if (isMobile) {
    const shortcuts = page.getByRole("navigation", { name: "Accesos del turno" });
    await expect(shortcuts.getByRole("link", { name: "Mesas" })).toHaveAttribute(
      "href",
      "/ventas#mesas",
    );
    await trigger.click();
    await expect(page.getByRole("dialog", { name: "Navegación" })).toBeVisible();
  }
  const sidebar = page.getByRole("navigation", { name: "Módulos disponibles" });
  const operation = sidebar.getByRole("button", { name: "Operación" });
  const administration = sidebar.getByRole("button", { name: "Administración" });
  await expect(sidebar.getByRole("link", { name: "Inicio" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(operation).toHaveAttribute("aria-expanded", "true");
  await expect(administration).toHaveAttribute("aria-expanded", "false");
  await administration.focus();
  await page.keyboard.press("Enter");
  await expect(sidebar.getByRole("link", { name: "Inventario" })).toHaveAttribute(
    "href",
    "/inventario",
  );
  await expect(sidebar.getByRole("link", { name: "Mesas" })).toHaveAttribute(
    "href",
    "/ventas#mesas",
  );
  await expect(sidebar.getByRole("link", { name: "Gastos" })).toHaveCount(0);

  if (isMobile) {
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "Navegación" })).toBeHidden();
    await expect(trigger).toBeFocused();
  }
  await context.setOffline(true);
  await expect(page.getByText("Red desconectada", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    (await page.viewportSize())!.width,
  );
  await page.screenshot({ path: test.info().outputPath("business-frame.png") });
  expect(errors).toEqual([]);
});
