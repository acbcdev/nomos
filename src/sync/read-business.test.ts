import "fake-indexeddb/auto";
import { expect, test } from "vitest";
import { readBusiness, savedBusiness, type ReadClient } from "./read-business";

/** Serves each table's rows in the pages PostgREST would. */
function backend(tables: Record<string, unknown[]>, userId: string) {
  return {
    auth: {
      getSession: async () => ({ data: { session: { user: { id: userId } } }, error: null }),
    },
    from: (name: string) => ({
      select: () => ({
        eq: () => ({
          order: () => ({
            range: async (from: number, to: number) => ({
              data: (tables[name] ?? []).slice(from, Math.min(to + 1, from + 1000)),
              error: null,
            }),
          }),
        }),
      }),
    }),
  } as unknown as ReadClient;
}

test("lee todas las filas, más allá del límite por petición, y guarda la copia local", async () => {
  const id = crypto.randomUUID();
  const user = crypto.randomUUID();
  const products = Array.from({ length: 2500 }, (_, index) => ({ id: String(index) }));

  const read = await readBusiness(
    backend({ businesses: [{ id, name: "Pan" }], products }, user),
    id,
  );

  expect(read.business.name).toBe("Pan");
  expect(read.products).toHaveLength(2500);
  expect(await savedBusiness(user)).toEqual(read);
});

test("en un celular compartido cada miembro conserva su propia copia", async () => {
  const id = crypto.randomUUID();
  const [ana, beto] = [crypto.randomUUID(), crypto.randomUUID()];
  const businesses = [{ id, name: "Pan" }];

  await readBusiness(backend({ businesses, payments: [{ id: "1" }] }, ana), id);
  expect(await savedBusiness(beto)).toBeUndefined();

  await readBusiness(backend({ businesses }, beto), id);
  expect((await savedBusiness(beto))?.payments).toHaveLength(0);
  expect((await savedBusiness(ana))?.payments).toHaveLength(1);
});
