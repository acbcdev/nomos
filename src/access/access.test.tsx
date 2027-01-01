import "fake-indexeddb/auto";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  readLocalAuthorizations,
  saveLocalAuthorization,
  saveLocalPin,
} from "@/devices/local-authorization";
import type { ReadClient } from "@/sync/read-business";
import { Access } from "./access";

const tables: Record<string, unknown[]> = {
  businesses: [{ id: "biz-1", name: "Café Laurel" }],
  members: [
    {
      id: "m1",
      user_id: "u1",
      email: "sofia@correo.co",
      name: "Sofía León",
      permissions: ["orders.write"],
    },
  ],
};

function fakeClient(businessId: string | null = "biz-1") {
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
  const rpc = vi.fn(async () => ({ data: businessId, error: null }));
  const from = (name: string) => ({
    select: () => ({
      eq: () => ({
        order: () => ({ range: async () => ({ data: tables[name] ?? [], error: null }) }),
      }),
    }),
  });
  return { auth, rpc, client: { auth, rpc, from } as unknown as ReadClient };
}

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

/** Leaves the device as it is after these members entered. */
async function enteredHere(
  ...members: { id: string; email: string; name: string; pin?: string }[]
) {
  await saveLocalAuthorization({
    businessId: "biz-1",
    deviceId: "d1",
    name: "Este dispositivo",
    expiresAt: Number.MAX_SAFE_INTEGER,
    authorizedUsers: members.map(({ id, email, name }) => ({ id, email, name, permissions: {} })),
    snapshot: {},
  });
  for (const { id, pin } of members) if (pin) await saveLocalPin(id, pin);
}
const sofia = { id: "u1", email: "sofia@correo.co", name: "Sofía León" };
const mateo = { id: "u2", email: "mateo@correo.co", name: "Mateo Ruiz" };

beforeEach(async () => {
  localStorage.clear();
  const open = indexedDB.open("nomos-device-access");
  await new Promise((resolve) => (open.onsuccess = resolve));
  const { result } = open;
  if (result.objectStoreNames.length) {
    const clear = result.transaction(["authorizations", "pins"], "readwrite");
    clear.objectStore("authorizations").clear();
    clear.objectStore("pins").clear();
    await new Promise((resolve) => (clear.oncomplete = resolve));
  }
  result.close();
});
afterEach(cleanup);

test("solo en el dispositivo: correo y código, sin crear un PIN", async () => {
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
  // Ready to type again: empty and with the focus.
  await waitFor(() => expect(screen.getByLabelText("Código")).toHaveFocus());
  expect(screen.getByLabelText("Código")).toHaveValue("");

  type("Código", "123 456");
  await waitFor(() => expect(onEntered).toHaveBeenCalled());
  expect(first.rpc).toHaveBeenCalledWith("enter_business", { p_name: "" });
  expect((await readLocalAuthorizations())[0].authorizedUsers).toEqual([
    { ...sofia, permissions: { "orders.write": true } },
  ]);

  cleanup();
  render(<Access client={fakeClient().client} online onEntered={vi.fn()} />);
  expect(await screen.findByLabelText("Correo")).toHaveValue("sofia@correo.co");
});

test("si alguien más entró aquí, crea un PIN y al volver basta con él", async () => {
  await enteredHere(mateo);
  const onEntered = vi.fn();
  render(<Access client={fakeClient().client} online onEntered={onEntered} />);
  await screen.findByLabelText("Correo");
  type("Correo", "sofia@correo.co");
  click("Continuar");
  await screen.findByLabelText("Código");
  type("Código", "123456");
  await screen.findByRole("heading", { name: "Hola, Sofía" });
  expect(onEntered).not.toHaveBeenCalled();
  type("Crea tu PIN", "111111");
  await waitFor(() => expect(onEntered).toHaveBeenCalled());

  cleanup();
  const again = fakeClient();
  const back = vi.fn();
  render(<Access client={again.client} online={false} onEntered={back} />);
  await screen.findByLabelText("Correo");
  type("Correo", "sofia@correo.co");
  click("Continuar");
  type("Tu PIN", "222222");
  expect(await screen.findByText("Ese PIN no coincide.")).toBeVisible();
  type("Tu PIN", "111111");
  await waitFor(() => expect(back).toHaveBeenCalled());
  expect(again.auth.signInWithOtp).not.toHaveBeenCalled();
});

test("con la sesión vencida pide un código y conserva el PIN", async () => {
  await enteredHere({ ...sofia, pin: "111111" });
  const { client, auth } = fakeClient();
  auth.getSession.mockResolvedValueOnce({ data: { session: null }, error: null } as never);
  const onEntered = vi.fn();
  render(<Access client={client} online onEntered={onEntered} />);
  await screen.findByRole("heading", { name: "Hola, Sofía" });
  type("Tu PIN", "111111");
  await screen.findByLabelText("Código");
  type("Código", "123456");
  await waitFor(() => expect(onEntered).toHaveBeenCalled());
});

test("tras cinco PIN errados pide un código y un PIN nuevo", async () => {
  await enteredHere({ ...sofia, pin: "111111" });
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
  await waitFor(() => expect(screen.getByLabelText("Código")).toBeEnabled());
  type("Código", "123456");
  expect(await screen.findByLabelText("Crea tu PIN")).toBeVisible();
});

test("sin invitación crea el negocio ahí mismo o corrige el correo", async () => {
  const { client, rpc } = fakeClient(null);
  const onEntered = vi.fn();
  render(<Access client={client} online onEntered={onEntered} />);
  await screen.findByLabelText("Correo");
  type("Correo", "sofia@correo.co");
  click("Continuar");
  await screen.findByLabelText("Código");
  type("Código", "123456");

  await screen.findByRole("heading", { name: "Crea tu negocio" });
  expect(screen.getByText(/No encontramos una invitación para/)).toBeVisible();
  expect(screen.getByRole("button", { name: "Cambiar correo" })).toBeVisible();
  expect(screen.queryByLabelText("Crea tu PIN")).not.toBeInTheDocument();
  type("Nombre del negocio", "Café Laurel");
  type("Tu nombre", "Sofía León");
  rpc.mockResolvedValueOnce({ data: "biz-1", error: null });
  click("Crear negocio");
  await waitFor(() => expect(onEntered).toHaveBeenCalled());
  expect(rpc).toHaveBeenLastCalledWith("create_business", {
    p_name: "Café Laurel",
    p_member_name: "Sofía León",
  });
});
