import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";

test("switching local people preserves each person on offline operations", async ({
  browser,
}, testInfo) => {
  test.setTimeout(120_000);
  const suffix = randomUUID();
  const ownerEmail = `nomos-owner-${suffix}@example.test`;
  const teammateEmail = `nomos-teammate-${suffix}@example.test`;
  const password = `Local-${suffix}!`;
  const ownerContext = await browser.newContext();
  const teammateContext = await browser.newContext();

  try {
    const page = await ownerContext.newPage();
    await page.goto("/configuracion");
    await page.getByLabel("Correo").fill(ownerEmail);
    await page.getByLabel("Contraseña").fill(password);
    await page.getByRole("button", { name: "Crear cuenta" }).click();
    await page.getByLabel("Nombre del negocio").fill("Cambio de persona");
    await page.getByRole("button", { name: "Crear negocio" }).click();

    const teammate = await teammateContext.newPage();
    await teammate.goto("/configuracion");
    await teammate.getByLabel("Correo").fill(teammateEmail);
    await teammate.getByLabel("Contraseña").fill(password);
    await teammate.getByRole("button", { name: "Crear cuenta" }).click();
    await expect(teammate.getByRole("status")).toContainText("Cuenta creada");

    await page.goto("/configuracion");
    await page.getByLabel("Correo de una persona registrada").fill(teammateEmail);
    await page.getByRole("button", { name: "Añadir al equipo" }).click();
    await expect(page.getByRole("status")).toContainText("Persona añadida");
    const teammateCard = page.getByRole("article").filter({ hasText: teammateEmail });
    await teammateCard.getByLabel("Operar Pedidos").check();
    await expect(page.getByRole("status")).toContainText("Permiso actualizado");

    await page.goto("/configuracion#dispositivos");
    await expect(page.getByRole("checkbox", { name: new RegExp(teammateEmail) })).toBeVisible();
    await page.getByRole("checkbox", { name: new RegExp(teammateEmail) }).check();
    await page.getByLabel("Nombre de este celular").fill("Simulador de cambio de persona");
    await page.getByRole("button", { name: "Preparar turno en este celular" }).click();
    await expect(
      page.getByRole("region", { name: "Dispositivos" }).getByRole("status"),
    ).toContainText("Turno preparado");

    for (const email of [ownerEmail, teammateEmail]) {
      const pinRow = page.getByTestId("pin-row").filter({ hasText: email });
      await pinRow
        .getByLabel(`PIN local de ${email}`)
        .fill(email === ownerEmail ? "042681" : "135790");
      await pinRow.getByRole("button", { name: "Guardar PIN" }).click();
      await expect(
        page.getByRole("region", { name: "Dispositivos" }).getByRole("status"),
      ).toContainText("PIN guardado solo en este celular");
    }

    await page.getByLabel("Entrar con PIN en este celular").fill("042681");
    await page.getByRole("button", { name: "Iniciar sesión local" }).click();
    await expect(page.getByText(`Sesión local: ${ownerEmail}`)).toBeVisible();
    await page.goto("/viabilidad/sync");
    await ownerContext.setOffline(true);
    await page.getByLabel("Etiqueta de operación").fill("Pendiente de la primera persona");
    await page.getByRole("button", { name: "Guardar en este dispositivo" }).click();
    await expect(page.getByText("Pendiente de la primera persona")).toBeVisible();

    await ownerContext.setOffline(false);
    await page.goto("/configuracion#dispositivos");
    await page.getByRole("button", { name: "Cambiar persona" }).click();
    await page.getByLabel("Entrar con PIN en este celular").fill("135790");
    await page.getByRole("button", { name: "Iniciar sesión local" }).click();
    await expect(page.getByText(`Sesión local: ${teammateEmail}`)).toBeVisible();

    await page.goto("/viabilidad/sync");
    await ownerContext.setOffline(true);
    await page.getByLabel("Etiqueta de operación").fill("Pendiente de la segunda persona");
    await page.getByRole("button", { name: "Guardar en este dispositivo" }).click();
    await expect(page.getByText("Pendiente de la primera persona")).toBeVisible();
    await expect(page.getByText("Pendiente de la segunda persona")).toBeVisible();
    await expect(page.getByText("2 pendientes", { exact: true })).toBeVisible();

    const authors = await page.evaluate(
      () =>
        new Promise<string[]>((resolve, reject) => {
          const request = indexedDB.open("nomos-sync-viability");
          request.onerror = () => reject(request.error);
          request.onsuccess = () => {
            const transaction = request.result.transaction("pending", "readonly");
            const records = transaction.objectStore("pending").getAll();
            records.onsuccess = () =>
              resolve(
                records.result
                  .map((record: { label: string; authorUserId: string }) => record.authorUserId)
                  .filter(Boolean),
              );
            records.onerror = () => reject(records.error);
          };
        }),
    );
    const users = await page.evaluate(
      ([ownerEmail, teammateEmail]) =>
        new Promise<string[]>((resolve, reject) => {
          const request = indexedDB.open("nomos-device-access");
          request.onerror = () => reject(request.error);
          request.onsuccess = () => {
            const transaction = request.result.transaction("authorizations", "readonly");
            const entries = transaction.objectStore("authorizations").getAll();
            entries.onsuccess = () =>
              resolve(
                entries.result.flatMap(
                  (entry: { authorizedUsers: { id: string; email: string }[] }) =>
                    entry.authorizedUsers
                      .filter((user) => [ownerEmail, teammateEmail].includes(user.email))
                      .map((user) => user.id),
                ),
              );
            entries.onerror = () => reject(entries.error);
          };
        }),
      [ownerEmail, teammateEmail],
    );
    expect(authors).toHaveLength(2);
    expect(new Set(authors)).toEqual(new Set(users));
    expect(new Set(authors).size).toBe(2);
  } finally {
    await ownerContext.close();
    await teammateContext.close();
  }
  testInfo.annotations.push({ type: "profile", description: testInfo.project.name });
});
