import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";

for (const scenario of [
  { name: "turn margin", turnEndsHours: 1 },
  { name: "hard limit", turnEndsHours: 65 },
]) {
  test(`real device authorization expires at the configured ${scenario.name}`, async ({ page }) => {
    await page.clock.install({ time: new Date() });
    const email = `nomos-turn-expiry-${randomUUID()}@example.test`;
    const password = `Local-${randomUUID()}!`;

    await page.goto("/configuracion");
    await page.getByLabel("Correo").fill(email);
    await page.getByLabel("Contraseña").fill(password);
    await page.getByRole("button", { name: "Crear cuenta" }).click();
    await page.getByLabel("Nombre del negocio").fill("Vigencia de turno");
    await page.getByRole("button", { name: "Crear negocio" }).click();
    await page.getByRole("checkbox", { name: /^Inventario/ }).check();
    await page.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(page.getByRole("status")).toContainText("Configuración del negocio guardada");
    await page.goto("/inventario");
    await page.getByLabel("Nombre del ingrediente").fill("Harina");
    await page.getByRole("button", { name: "Añadir a Inventario" }).click();
    await expect(page.getByText("Harina", { exact: true })).toBeVisible();

    await page.goto("/configuracion#dispositivos");
    const schedule = await page.evaluate((hours) => {
      const turnEnds = new Date(Date.now() + hours * 60 * 60 * 1000);
      const local = new Date(turnEnds.getTime() - turnEnds.getTimezoneOffset() * 60_000);
      return {
        localValue: local.toISOString().slice(0, 16),
        turnEndsAt: turnEnds.getTime(),
        now: Date.now(),
      };
    }, scenario.turnEndsHours);
    await page.getByLabel("Fin del turno").fill(schedule.localValue);
    await page.getByLabel("Nombre de este celular").fill("Simulador de turno");
    await expect(
      page.getByText("Fin de turno + 12 h de margen; límite 72 h desde preparación."),
    ).toBeVisible();
    await page.getByRole("button", { name: "Preparar turno en este celular" }).click();
    await expect(page.getByText("Turno preparado.")).toBeVisible();
    await expect(page.getByText("Puede operar según permisos")).toBeVisible();
    await page.getByLabel(`PIN local de ${email}`).fill("042681");
    await page.getByRole("button", { name: "Guardar PIN" }).click();
    await expect(
      page.getByRole("region", { name: "Dispositivos" }).getByRole("status"),
    ).toContainText("PIN guardado solo en este celular");
    await page.getByLabel("Entrar con PIN en este celular").fill("042681");
    await page.getByRole("button", { name: "Iniciar sesión local" }).click();
    await expect(page.getByText(`Sesión local: ${email}`)).toBeVisible();

    const expiresAt = await page.evaluate(
      () =>
        new Promise<number>((resolve, reject) => {
          const request = indexedDB.open("nomos-device-access");
          request.onerror = () => reject(request.error);
          request.onsuccess = () => {
            const transaction = request.result.transaction("authorizations", "readonly");
            const records = transaction.objectStore("authorizations").getAll();
            records.onsuccess = () => resolve(records.result[0].expiresAt);
            records.onerror = () => reject(records.error);
          };
        }),
    );
    const expectedExpiry =
      scenario.name === "turn margin"
        ? schedule.turnEndsAt + 12 * 60 * 60 * 1000
        : schedule.now + 72 * 60 * 60 * 1000;
    expect(Math.abs(expiresAt - expectedExpiry)).toBeLessThan(60_000);

    await page.goto("/inventario");
    await expect(page.getByLabel("Artículo")).toBeVisible();
    await page.context().setOffline(true);
    await page.clock.setFixedTime(new Date(expiresAt + 1));
    await page.clock.runFor(30_000);
    expect(await page.evaluate(() => Date.now())).toBeGreaterThan(expiresAt);
    await page.getByLabel("Artículo").selectOption({ label: "Harina · saldo 0 g" });
    await page.getByLabel("Cantidad de paquetes").fill("1");
    await page.getByRole("button", { name: "Guardar entrada" }).click();
    await expect(page.getByRole("alert")).toContainText(
      "Este celular no tiene permiso vigente para registrar entradas.",
    );
    await expect(page.getByRole("heading", { name: "Entradas pendientes" })).toHaveCount(0);
  });
}
