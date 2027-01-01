import "fake-indexeddb/auto";
import { expect, test, vi } from "vitest";
import type { ReadClient } from "./read-business";
import { receipts } from "./receipts";

const file = (name: string) => new File(["recibo"], name, { type: "application/pdf" });

test("un comprobante espera a su gasto, y si falla la subida se queda para la próxima", async () => {
  const upload = vi
    .fn<(path: string, body: Blob, options: object) => Promise<{ error: object | null }>>()
    .mockResolvedValueOnce({ error: { message: "sin red" } })
    .mockResolvedValue({ error: null });
  const client = { storage: { from: () => ({ upload }) } } as unknown as ReadClient;
  await receipts.keep("e1", "biz", "u1", file("uno.pdf"));
  await receipts.keep("e2", "biz", "u2", file("ajeno.pdf"));

  await receipts.send(client, "biz", "u1", ["e1"]);
  expect(upload).not.toHaveBeenCalled();

  await receipts.send(client, "biz", "u1", []);
  expect([...(await receipts.waiting("biz", "u1"))]).toEqual([["e1", "uno.pdf"]]);

  await receipts.send(client, "biz", "u1", []);
  expect(upload).toHaveBeenLastCalledWith("biz/e1", expect.any(Blob), { upsert: true });
  expect((await receipts.waiting("biz", "u1")).size).toBe(0);
  // Another member's file leaves with their own session.
  expect((await receipts.waiting("biz", "u2")).size).toBe(1);
});
