import "fake-indexeddb/auto";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { readLocalAuthorizations } from "@/devices/local-authorization";
import type { BackendClient } from "@/business/business-types";
import { Access } from "./access";

const entry = {
  businessId: "biz-1",
  business: "Café Laurel",
  name: "Sofía León",
  authorizationId: "auth-1",
  expiresAt: "2999-01-01T00:00:00Z",
  snapshot: { business: { name: "Café Laurel" } },
  members: [
    {
      id: "u1",
      email: "sofia@correo.co",
      name: "Sofía León",
      permissions: { "orders.write": true },
    },
  ],
};

function fakeClient(result: unknown = entry) {
  const auth = {
    signInWithOtp: vi.fn(async () => ({ error: null })),
    verifyOtp: vi.fn(async ({ token }: { token: string }) =>
      token === "123456"
        ? { data: { user: { id: "u1" } }, error: null }
        : { data: { user: null }, error: { message: "bad" } },
    ),
    getSession: vi.fn(async () => ({ data: { session: { user: { id: "u1" } } }, error: null })),
    setSession: vi.fn(async () => ({ error: null })),
  };
  const rpc = vi.fn(async () => ({ data: result, error: null }));
  return { auth, rpc, client: { auth, rpc } as unknown as BackendClient };
}

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

beforeEach(() => localStorage.clear());
afterEach(cleanup);

test("primer ingreso con código y PIN, y al volver basta el PIN", async () => {
  const first = fakeClient();
  const onEntered = vi.fn();
  render(<Access client={first.client} online onEntered={onEntered} />);

  await screen.findByLabelText("Correo");
  type("Correo", " Sofia@Correo.co ");
  click("Continuar");
  await screen.findByRole("heading", { name: "Escribe el código" });
  expect(first.auth.signInWithOtp).toHaveBeenCalledWith(
    expect.objectContaining({ email: "sofia@correo.co" }),
  );

  type("Código", "000000");
  expect(await screen.findByText("Ese código no coincide.")).toBeVisible();

  type("Código", "123456");
  await screen.findByRole("heading", { name: "Hola, Sofía" });
  type("Crea tu PIN", "111111");
  click("Entrar");
  await waitFor(() => expect(onEntered).toHaveBeenCalled());
  expect((await readLocalAuthorizations())[0].authorizedUsers[0].email).toBe("sofia@correo.co");

  cleanup();
  const again = fakeClient();
  const back = vi.fn();
  render(<Access client={again.client} online={false} onEntered={back} />);

  await screen.findByRole("heading", { name: "Hola, Sofía" });
  type("Tu PIN", "222222");
  expect(await screen.findByText("Ese PIN no coincide.")).toBeVisible();
  type("Tu PIN", "111111");
  await waitFor(() => expect(back).toHaveBeenCalled());
  expect(again.auth.signInWithOtp).not.toHaveBeenCalled();
});

test("tras cinco PIN errados pide un código", async () => {
  const { client, auth } = fakeClient();
  render(<Access client={client} online onEntered={vi.fn()} />);
  await screen.findByRole("heading", { name: "Hola, Sofía" });

  for (let attempt = 1; attempt <= 5; attempt++) {
    await waitFor(() => expect(screen.getByLabelText("Tu PIN")).toBeEnabled());
    type("Tu PIN", "222222");
    await waitFor(() =>
      expect(
        JSON.parse(localStorage.getItem("nomos-pin-misses:u1") ?? "{}") as object,
      ).toMatchObject({ count: attempt }),
    );
  }

  await screen.findByRole("heading", { name: "Escribe el código" });
  expect(auth.signInWithOtp).toHaveBeenCalled();
});

test("sin invitación ofrece otro correo o crear un negocio", async () => {
  const { client } = fakeClient(null);
  render(<Access client={client} online onEntered={vi.fn()} />);
  await screen.findByRole("heading", { name: "Hola, Sofía" });
  click("Cambiar correo");
  type("Correo", "nadie@correo.co");
  click("Continuar");
  await screen.findByLabelText("Código");
  type("Código", "123456");

  await screen.findByRole("heading", { name: "No encontramos tu invitación" });
  click("Crear un negocio");
  expect(screen.getByLabelText("Nombre del negocio")).toBeVisible();
});
