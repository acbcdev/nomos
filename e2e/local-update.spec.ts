import { devices, expect, test } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { cp, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";

test("reiniciar el navegador y actualizar la PWA conserva registros y pendientes", async ({
  playwright,
}, testInfo) => {
  test.setTimeout(120_000);
  const temp = await mkdtemp(join(tmpdir(), "nomos-pwa-"));
  const first = join(temp, "first");
  const second = join(temp, "second");
  await cp("dist", first, { recursive: true });
  execFileSync(
    "pnpm",
    ["exec", "vite", "build", "--config", "e2e/fixtures/update.vite.config.ts", "--outDir", second],
    { stdio: "pipe" },
  );
  let deployed = first;
  const mime: Record<string, string> = {
    ".html": "text/html",
    ".js": "text/javascript",
    ".css": "text/css",
    ".json": "application/json",
    ".webmanifest": "application/manifest+json",
    ".png": "image/png",
    ".svg": "image/svg+xml",
  };
  const server = createServer(async (request, response) => {
    const path = new URL(request.url!, "http://localhost").pathname;
    const file = path === "/" || !extname(path) ? "index.html" : path.slice(1);
    try {
      const body = await readFile(join(deployed, file));
      response.writeHead(200, {
        "Content-Type": mime[extname(file)] ?? "application/octet-stream",
        "Cache-Control": "no-store",
      });
      response.end(body);
    } catch {
      response.writeHead(404);
      response.end();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Servidor sin puerto");
  const url = `http://127.0.0.1:${address.port}/viabilidad/local`;
  const profile = join(temp, "profile");
  const browserType =
    testInfo.project.name === "webkit-mobile" ? playwright.webkit : playwright.chromium;
  const device =
    testInfo.project.name === "webkit-mobile"
      ? devices["iPhone 17"]
      : testInfo.project.name === "chromium-mobile"
        ? devices["Pixel 7"]
        : {};
  let context = await browserType.launchPersistentContext(profile, device);
  try {
    let page = await context.newPage();
    await page.goto(url);
    await page.getByLabel("Etiqueta de prueba").fill("Pendiente durante actualización");
    await page.getByRole("button", { name: "Guardar en este dispositivo" }).click();
    await expect(page.getByRole("status")).toContainText("Guardado en este dispositivo");
    await expect(page.getByText("Disponible sin conexión")).toBeVisible();
    await context.close();

    context = await browserType.launchPersistentContext(profile, { ...device, offline: true });
    page = await context.newPage();
    await page.goto(url);
    await expect(page.getByRole("listitem")).toHaveText("Pendiente durante actualización");
    await expect(page.getByText("1 operación pendiente")).toBeVisible();
    await context.setOffline(false);
    deployed = second;
    await page.evaluate(
      `navigator.serviceWorker.getRegistration().then(registration => registration.update())`,
    );
    // Reloading the first shell reconnects the prompt to the waiting worker.
    await page.reload();
    await expect(page.getByRole("button", { name: "Actualizar aplicación" })).toBeVisible();
    await expect(page.locator('meta[name="test-release"]')).toHaveCount(0);
    await page.getByRole("button", { name: "Actualizar aplicación" }).click();
    await expect(page.locator('meta[name="test-release"]')).toHaveAttribute("content", "second");
    await expect(page.getByRole("listitem")).toHaveText("Pendiente durante actualización");
    await expect(page.getByText("1 operación pendiente")).toBeVisible();
    await context.setOffline(true);
    await page.reload();
    await expect(page.locator('meta[name="test-release"]')).toHaveAttribute("content", "second");
    await expect(page.getByRole("listitem")).toHaveText("Pendiente durante actualización");
    await expect(page.getByText("1 operación pendiente")).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath("actualizacion-con-pendientes.png"),
      fullPage: true,
    });
  } finally {
    await context.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await rm(temp, { recursive: true, force: true });
  }
});
