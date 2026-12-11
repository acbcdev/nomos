import { pbkdf2Sync } from "node:crypto";
import { expect, test } from "@playwright/test";

const businessId = "00000000-0000-4000-8000-000000000001";
const personId = "00000000-0000-4000-8000-000000000002";
const email = "operadora@example.test";
const pin = "042681";

test("enlaces de Turno abren Configuración y un celular preparado admite PIN offline sin permisos de administración", async ({
  page,
  context,
}) => {
  // The fixture has a local device authorization and PIN, but no online account session.
  await page.route("**/auth/v1/signup", (route) =>
    route.fulfill({
      status: route.request().method() === "OPTIONS" ? 204 : 400,
      headers: {
        "access-control-allow-origin": "*",
        "access-control-allow-methods": "POST, OPTIONS",
        "access-control-allow-headers": "*",
      },
      json: { code: "anonymous_provider_disabled", msg: "La prueba usa un PIN local." },
    }),
  );
  await page.goto("/turno");
  await expect(page).toHaveURL(/\/configuracion#dispositivos$/);
  const settings = page.getByRole("region", { name: "Dispositivos" });
  await expect(settings).toBeVisible();
  const salt = Buffer.alloc(16, 17);
  const digest = pbkdf2Sync(pin, salt, 210_000, 32, "sha256").toString("hex");
  await page.evaluate(
    async ({ businessId, personId, email, salt, digest }) => {
      const deviceId = "nomos-pin-configuration-test";
      localStorage.setItem("nomos-sync-device-id", deviceId);
      await new Promise<void>((resolve, reject) => {
        const open = indexedDB.open("nomos-device-access", 10);
        open.onupgradeneeded = () => {
          open.result.createObjectStore("authorizations", { keyPath: "businessId" });
          open.result.createObjectStore("pins", { keyPath: "userId" });
        };
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction(["authorizations", "pins"], "readwrite");
          tx.objectStore("authorizations").put({
            businessId,
            deviceId,
            name: "Mostrador",
            status: "authorized",
            expiresAt: Date.now() + 60 * 60 * 1000,
            authorizedUsers: [{ id: personId, email, permissions: { "orders.write": true } }],
            snapshot: {},
          });
          tx.objectStore("pins").put({ userId: personId, salt, digest });
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      });
    },
    { businessId, personId, email, salt: salt.toString("hex"), digest },
  );

  await page.goto("/ventas");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await page.goto("/configuracion#dispositivos");
  await expect(page.getByText("Red desconectada", { exact: true })).toBeVisible();
  await expect(settings.getByRole("heading", { name: "Preparar este dispositivo" })).toHaveCount(0);
  await expect(settings.getByRole("heading", { name: "Autorizaciones" })).toHaveCount(0);
  await expect(settings.getByRole("button", { name: "Guardar PIN" })).toHaveCount(0);
  await settings.getByLabel("Entrar con PIN en este celular").fill(pin);
  await settings.getByRole("button", { name: "Iniciar sesión local" }).click();
  await expect(settings.getByText(`Sesión local: ${email}`)).toBeVisible();
});
