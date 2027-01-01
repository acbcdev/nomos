import { expect, test } from "@playwright/test";

test("Inicio se adapta a celular, tablet y escritorio y conserva el salto al contenido", async ({
  page,
}, testInfo) => {
  // Inicio only shows once someone has entered on this device.
  await page.goto("/entrar");
  await expect(page.getByLabel("Correo")).toBeVisible();
  await page.evaluate(async () => {
    localStorage.setItem("nomos-local-session:biz-1", "u1");
    const open = indexedDB.open("nomos-device-access");
    await new Promise((resolve) => (open.onsuccess = resolve));
    const save = open.result.transaction("authorizations", "readwrite");
    save.objectStore("authorizations").put({
      businessId: "biz-1",
      deviceId: "d1",
      name: "Mostrador",
      expiresAt: Date.now() + 3_600_000,
      authorizedUsers: [{ id: "u1", email: "camila@example.test", permissions: {} }],
      snapshot: { business: { name: "Café Laurel", enabled_modules: [] } },
    });
    await new Promise((resolve) => (save.oncomplete = resolve));
    open.result.close();
  });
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
