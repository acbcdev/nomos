import { randomUUID } from "node:crypto";
import { test as base, expect, type Page } from "@playwright/test";
import type { Operations } from "../../src/sync/outbox";
import { demoCode } from "../../dev/demo-seed.ts";

export { expect };

/** A business of its own for each test, written straight to the demo backend. */
export type Business = {
  email: string;
  /** Records an operation from outside the browser, as another device would. */
  apply: <Type extends keyof Operations>(type: Type, data: Operations[Type]) => Promise<string>;
  /** Every row of a table, as the server has it. */
  rows: (table: string) => Promise<Record<string, unknown>[]>;
  /** Signs in on this browser with the emailed code. */
  enter: (page: Page) => Promise<void>;
};

export async function signIn(page: Page, email: string) {
  await page.goto("/entrar");
  await page.getByLabel("Correo").fill(email);
  await page.getByRole("button", { name: "Continuar" }).click();
  await page.getByLabel("Código").fill(demoCode);
}

export const test = base.extend<{ business: Business }>({
  business: async ({ request }, provide) => {
    const email = `${randomUUID()}@nomos.test`;
    const session = await request.post("/auth/v1/verify", { data: { email, token: demoCode } });
    const headers = { authorization: `Bearer ${(await session.json()).access_token}` };
    const rpc = async (name: string, data: object) => {
      const response = await request.post(`/rest/v1/rpc/${name}`, { headers, data });
      expect(response.ok(), await response.text()).toBe(true);
      return response;
    };
    const created = await rpc("create_business", { p_name: "Café Laurel", p_member_name: "Ana" });
    const businessId = (await created.json()) as string;

    const apply: Business["apply"] = async (type, data) => {
      const id = randomUUID();
      await rpc("apply_operation", {
        p_id: id,
        p_business_id: businessId,
        p_type: type,
        p_data: data,
        p_recorded_at: new Date().toISOString(),
      });
      return id;
    };
    await apply("business.save", {
      modules: ["pedidos", "mesas", "encargos", "inventario", "gastos", "notas"],
      payment_methods: ["nequi"],
    });
    await provide({
      email,
      apply,
      rows: async (table) => (await request.get(`/rest/v1/${table}?select=*`, { headers })).json(),
      async enter(page) {
        await signIn(page, email);
        await expect(page.getByRole("heading", { level: 1, name: "Inicio" })).toBeVisible();
      },
    });
  },
});

/** Cuts the network once the app can open without it. */
export async function goOffline(page: Page) {
  await page.evaluate("navigator.serviceWorker.ready");
  await page.context().setOffline(true);
}

/** Everything recorded offline has reached the server. */
export async function reconnect(page: Page) {
  await page.context().setOffline(false);
  await expect(page.getByRole("button", { name: /En línea/ })).toBeVisible();
  await expect(page.getByText(/\d+ pendiente/)).toHaveCount(0);
}
