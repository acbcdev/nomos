import { beforeEach, expect, test, vi } from "vitest";
import { applyPendingSession, createBackendClient, switchSession } from "./client";

const saved = { access_token: "a", refresh_token: "r" };

function fakeClient(current: string, failure: object | null = null) {
  const auth = {
    getSession: vi.fn(async () => ({ data: { session: { user: { id: current } } }, error: null })),
    setSession: vi.fn(async () => ({ error: failure })),
    signOut: vi.fn(async () => ({ error: null })),
  };
  return { auth, client: { auth } as never };
}

beforeEach(() => localStorage.clear());

test("activa la sesión guardada de quien entra", async () => {
  localStorage.setItem("nomos-session:laura", JSON.stringify(saved));
  const { auth, client } = fakeClient("camila");

  expect(await switchSession(client, "laura")).toBe(true);
  expect(auth.setSession).toHaveBeenCalledWith(saved);
});

test("sin sesión guardada hace falta un código", async () => {
  const { auth, client } = fakeClient("camila");

  expect(await switchSession(client, "laura")).toBe(false);
  expect(auth.setSession).not.toHaveBeenCalled();
});

test("sin conexión deja pendiente el cambio de sesión", async () => {
  localStorage.setItem("nomos-session:laura", JSON.stringify(saved));
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  const { client } = fakeClient("camila", { message: "offline" });

  expect(await switchSession(client, "laura")).toBe(false);
  expect(localStorage.getItem("nomos-pending-member")).toBe("laura");
  vi.restoreAllMocks();
});

test("sin conexión y sin sesión guardada también queda pendiente", async () => {
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  const { client } = fakeClient("camila");

  expect(await switchSession(client, "laura")).toBe(false);
  expect(localStorage.getItem("nomos-pending-member")).toBe("laura");
  vi.restoreAllMocks();
});

test("al volver la conexión, si la sesión pendiente no sirve se cierra la ajena y pide código", async () => {
  localStorage.setItem("nomos-pending-member", "laura");
  const { auth, client } = fakeClient("camila");
  const askForCode = vi.fn();

  await applyPendingSession(client, askForCode);

  expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
  expect(askForCode).toHaveBeenCalled();
});

test("cada pantalla usa el mismo cliente, y una sola sesión se renueva", () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const first = createBackendClient("http://localhost:54321", "publica");

  expect(createBackendClient("http://localhost:54321", "publica")).toBe(first);
  expect(warn).not.toHaveBeenCalledWith(expect.stringContaining("Multiple GoTrueClient"));
  warn.mockRestore();
});
