import { expect, test } from "vitest";
import { availableBusinessLinks } from "./business-navigation-links";

test("shows only enabled modules the current person can access", () => {
  const links = availableBusinessLinks(["pedidos", "mesas", "gastos"], { "tables.write": true });
  expect(links.map((link) => link.key)).toEqual(["mesas"]);
});

test("keeps configuration available to authorized setup roles and not to operators", () => {
  expect(
    availableBusinessLinks(["pedidos"], { "members.write": true }).map((link) => link.key),
  ).toEqual(["configuracion"]);
  for (const permission of ["businesses.write", "products.write"]) {
    expect(availableBusinessLinks([], { [permission]: true }).map((link) => link.key)).toEqual([
      "configuracion",
    ]);
  }
  expect(
    availableBusinessLinks(["pedidos"], { "accounts.write": true }).map((link) => link.key),
  ).toEqual(["pedidos"]);
});
