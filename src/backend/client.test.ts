import { beforeEach, expect, test, vi } from "vitest";
import { switchSession } from "./client";

const saved = { access_token: "a", refresh_token: "r" };

function fakeClient(current: string, failure: object | null = null) {
  const auth = {
    getSession: vi.fn(async () => ({ data: { session: { user: { id: current } } }, error: null })),
    setSession: vi.fn(async () => ({ error: failure })),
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
  expect(localStorage.getItem("nomos-pending-person")).toBe("laura");
  vi.restoreAllMocks();
});
