import "fake-indexeddb/auto";
import { expect, test } from "vitest";
import { createLocalStore } from "./storage";

test("recupera el registro y su operación pendiente al reabrir el almacenamiento", async () => {
  const name = `local-${crypto.randomUUID()}`;
  const store = createLocalStore(name);
  const record = { id: "registro-1", operationId: "operacion-1", label: "Prueba offline" };
  await store.save(record);
  store.close();

  const reopened = createLocalStore(name);
  expect(await reopened.read()).toEqual({
    records: [{ ...record, status: "pending" }],
    pending: [{ ...record, status: "pending" }],
  });
  reopened.close();
});

test("revierte el registro cuando falla el pendiente y permite guardar después", async () => {
  const name = `local-${crypto.randomUUID()}`;
  const store = createLocalStore(name);
  const original = { id: "registro-1", operationId: "operacion-1", label: "Conservado" };
  await store.save(original);
  await expect(
    store.save({ id: "registro-2", operationId: "operacion-1", label: "No guardado" }),
  ).rejects.toMatchObject({ name: "ConstraintError" });
  store.close();

  const reopened = createLocalStore(name);
  expect(await reopened.read()).toEqual({
    records: [{ ...original, status: "pending" }],
    pending: [{ ...original, status: "pending" }],
  });
  const recovered = { id: "registro-3", operationId: "operacion-3", label: "Recuperado" };
  await reopened.save(recovered);
  expect(await reopened.read()).toEqual({
    records: [
      { ...original, status: "pending" },
      { ...recovered, status: "pending" },
    ],
    pending: [
      { ...original, status: "pending" },
      { ...recovered, status: "pending" },
    ],
  });
  reopened.close();
});

test("conserva el estado local de una operación y permite reintentarla", async () => {
  const name = `local-${crypto.randomUUID()}`;
  const store = createLocalStore(name);
  const record = {
    id: "registro-1",
    operationId: "operacion-1",
    label: "Conservar",
    status: "pending" as const,
  };
  await store.save(record);
  await store.updatePending("operacion-1", { status: "failed" });
  expect((await store.read()).pending[0]).toMatchObject({ ...record, status: "failed" });
  await store.updatePending("operacion-1", { status: "sent" });
  expect((await store.read()).pending[0]).toMatchObject({ ...record, status: "sent" });
  store.close();
});

test("conserva la clave local al conciliar una respuesta perdida antes del reintento", async () => {
  const store = createLocalStore(`local-${crypto.randomUUID()}`);
  const record = {
    id: "clave-local",
    operationId: "operacion-remota",
    label: "Reintento idempotente",
  };
  await store.save(record);
  await store.updatePending(record.operationId, { status: "failed", error: "respuesta perdida" });
  await store.mergeRemote([{ ...record, id: record.operationId, status: "sent" }]);
  await store.updatePending(record.operationId, { status: "sent", error: undefined });

  const snapshot = await store.read();
  expect(snapshot.records).toHaveLength(1);
  expect(snapshot.records[0]).toMatchObject({ ...record, status: "sent" });
  expect(snapshot.pending[0]).toMatchObject({ ...record, status: "sent" });
  store.close();
});
