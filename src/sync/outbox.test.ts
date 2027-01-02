import "fake-indexeddb/auto";
import { expect, test, vi } from "vitest";
import { applyNow, outbox, type OutboxClient } from "./outbox";

const member = "11111111-1111-4111-8111-111111111111";

type Reply = { error: { code: string; message: string } | null; status: number };
const applied: Reply = { error: null, status: 204 };
const rejected: Reply = { error: { code: "P0001", message: "Permiso requerido" }, status: 400 };
const offline: Reply = { error: { code: "", message: "TypeError: Failed to fetch" }, status: 0 };

function backend(replies: Reply[], userId = member) {
  const rpc = vi.fn(async () => replies.shift() ?? applied);
  const client = {
    rpc,
    auth: { getSession: async () => ({ data: { session: { user: { id: userId } } } }) },
  } as unknown as OutboxClient;
  return { client, rpc };
}

test("envía lo pendiente en el orden en que se registró, una sola vez", async () => {
  const business = crypto.randomUUID();
  const account = await outbox.record(business, member, "account.create", {
    name: "Luis",
    mode: "counter",
  });
  await outbox.record(business, member, "account.rename", { account_id: account, name: "Lu" });
  const { client, rpc } = backend([]);

  await outbox.send(client, business, member);

  expect(rpc.mock.calls.map((call) => (call as unknown[])[1])).toMatchObject([
    { p_id: account, p_business_id: business, p_type: "account.create" },
    { p_type: "account.rename", p_data: { account_id: account, name: "Lu" } },
  ]);
  await outbox.send(client, business, member);
  expect(rpc).toHaveBeenCalledTimes(2);
  const sent = (await outbox.pending(business, member)).filter((item) => item.sent);
  expect(sent).toHaveLength(2);
  await outbox.settle(sent.map((item) => item.id));
  expect(await outbox.pending(business, member)).toEqual([]);
});

test("una operación rechazada queda en local con su error y no frena las demás", async () => {
  const business = crypto.randomUUID();
  const first = await outbox.record(business, member, "note.create", { name: "a", text: "b" });
  await outbox.record(business, member, "note.create", { name: "c", text: "d" });
  const { client } = backend([rejected]);

  await outbox.send(client, business, member);

  expect((await outbox.pending(business, member)).filter((item) => !item.sent)).toMatchObject([
    { id: first, error: "Permiso requerido" },
  ]);
});

test("sin conexión se detiene y reintenta con el mismo identificador", async () => {
  const business = crypto.randomUUID();
  const first = await outbox.record(business, member, "note.create", { name: "a", text: "b" });
  await outbox.record(business, member, "note.create", { name: "c", text: "d" });
  const down = backend([offline]);

  await expect(outbox.send(down.client, business, member)).rejects.toThrow(
    "Sin conexión con el servidor.",
  );
  expect(down.rpc).toHaveBeenCalledTimes(1);

  const up = backend([]);
  await outbox.send(up.client, business, member);
  expect((up.rpc.mock.calls[0] as unknown[])[1]).toMatchObject({ p_id: first });
});

test("si la sesión no se pudo renovar, informa ese error y conserva lo pendiente", async () => {
  const business = crypto.randomUUID();
  await outbox.record(business, member, "note.create", { name: "a", text: "b" });
  const client = {
    auth: {
      getSession: async () => ({ data: { session: null }, error: { message: "Failed to fetch" } }),
    },
  } as unknown as OutboxClient;

  await expect(outbox.send(client, business, member)).rejects.toThrow("Failed to fetch");
  expect(await outbox.pending(business, member)).toHaveLength(1);
});

test("nadie envía las operaciones de otro miembro", async () => {
  const business = crypto.randomUUID();
  await outbox.record(business, member, "note.create", { name: "a", text: "b" });
  const { client, rpc } = backend([], crypto.randomUUID());

  await expect(outbox.send(client, business, member)).rejects.toThrow("sesión");
  expect(rpc).not.toHaveBeenCalled();
});

test("un 429 no es un rechazo: la operación queda pendiente para otro intento", async () => {
  const [business, member] = [crypto.randomUUID(), crypto.randomUUID()];
  const client = {
    auth: {
      getSession: async () => ({ data: { session: { user: { id: member } } }, error: null }),
    },
    rpc: async () => ({ error: { message: "Too Many Requests" }, status: 429 }),
  } as unknown as OutboxClient;
  await outbox.record(business, member, "account.rename", { account_id: "a", name: "b" });

  await expect(outbox.send(client, business, member)).rejects.toThrow("Too Many Requests");
  expect((await outbox.pending(business, member))[0]?.error).toBeUndefined();
});

test("un cambio que pide conexión, sin red, lo dice con palabras de la app", async () => {
  const { client } = backend([offline]);

  expect(await applyNow(client, crypto.randomUUID(), "note.create", { name: "a", text: "b" })).toBe(
    "Sin conexión con el servidor.",
  );
});
