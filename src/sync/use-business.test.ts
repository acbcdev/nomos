import "fake-indexeddb/auto";
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { saveLocalAuthorization, setLocalActiveUser } from "@/devices/local-authorization";

const server = vi.hoisted(() => ({
  /** Operations the server took, in order. */
  applied: [] as { p_id: string; p_type: string }[],
  reads: 0,
  /** When set, the server holds its answers until it settles. */
  gate: Promise.resolve(),
  reject: "",
  user: "",
  business: "",
}));

vi.mock("@/backend/client", () => {
  vi.stubEnv("VITE_SUPABASE_URL", "http://test");
  vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "test");
  const session = { data: { session: { user: { id: server.user } } }, error: null };
  const rows = (name: string) => {
    if (name === "businesses") {
      server.reads++;
      return [{ id: server.business, name: "Pan" }];
    }
    if (name === "operations") return server.applied.map(({ p_id }) => ({ id: p_id }));
    if (name === "members")
      return [{ id: "m", user_id: server.user, permissions: ["accounts.write"] }];
    return [];
  };
  return {
    getSession: async () => ({ user: { id: server.user } }),
    createBackendClient: () => ({
      auth: {
        getSession: async () => ({
          ...session,
          data: { session: { user: { id: server.user } } },
        }),
      },
      rpc: async (_name: string, args: { p_id: string; p_type: string }) => {
        await server.gate;
        if (server.reject === args.p_type)
          return { error: { message: "No se puede" }, status: 400 };
        server.applied.push(args);
        return { error: null, status: 204 };
      },
      from: (name: string) => ({
        select: () => ({
          eq: () => ({ order: () => ({ range: async () => ({ data: rows(name), error: null }) }) }),
        }),
      }),
    }),
  };
});

const { useBusiness } = await import("./use-business");

beforeEach(async () => {
  Object.assign(server, { applied: [], reads: 0, gate: Promise.resolve(), reject: "" });
  server.user = crypto.randomUUID();
  server.business = crypto.randomUUID();
  await saveLocalAuthorization({
    businessId: server.business,
    deviceId: "d",
    name: "",
    expiresAt: Number.MAX_SAFE_INTEGER,
    authorizedUsers: [],
    snapshot: {},
  });
  setLocalActiveUser(server.business, server.user);
});

async function open() {
  const { result } = renderHook(() => useBusiness());
  await waitFor(() => expect(result.current.copy).not.toBeNull());
  await waitFor(() => expect(result.current.syncing).toBe(false));
  return result;
}

test("registrar termina al guardar en local, sin esperar al servidor", async () => {
  const hook = await open();
  let release = () => {};
  server.gate = new Promise((resolve) => (release = resolve));

  let id: string | null = null;
  await act(async () => {
    id = await hook.current.record("note.create", { name: "a", text: "b" });
  });

  expect(hook.current.pending).toMatchObject([{ id }]);
  expect(server.applied).toEqual([]);

  release();
  await waitFor(() => expect(hook.current.pending).toEqual([]));
  expect(server.applied).toMatchObject([{ p_id: id }]);
});

test("lo registrado mientras se envía sale después, en orden, con una sola lectura más", async () => {
  const hook = await open();
  let release = () => {};
  server.gate = new Promise((resolve) => (release = resolve));
  const reads = server.reads;

  await act(async () => {
    await hook.current.record("note.create", { name: "1", text: "x" });
    await hook.current.record("account.create", { name: "2", mode: "counter" });
    await hook.current.record("account.cancel", { account_id: "2", reason: "x" });
  });
  release();
  await waitFor(() => expect(hook.current.pending).toEqual([]));

  expect(server.applied.map((item) => item.p_type)).toEqual([
    "note.create",
    "account.create",
    "account.cancel",
  ]);
  expect(server.reads - reads).toBeLessThanOrEqual(2);
});

test("un rechazo queda en lo pendiente con su motivo hasta descartarlo", async () => {
  const hook = await open();
  server.reject = "note.create";

  let id: string | null = null;
  await act(async () => {
    id = await hook.current.record("note.create", { name: "a", text: "b" });
  });
  await waitFor(() => expect(hook.current.pending).toMatchObject([{ id, error: "No se puede" }]));

  await act(() => hook.current.discard(id!));
  expect(hook.current.pending).toEqual([]);
});

test("lo registrado sin conexión sale solo al volver la red", async () => {
  const hook = await open();
  const network = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  await act(async () => {
    await hook.current.record("note.create", { name: "a", text: "b" });
  });
  expect(server.applied).toEqual([]);

  network.mockRestore();
  act(() => void window.dispatchEvent(new Event("online")));
  await waitFor(() => expect(hook.current.pending).toEqual([]));
  expect(server.applied).toHaveLength(1);
});
