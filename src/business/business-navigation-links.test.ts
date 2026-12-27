import { expect, test } from "vitest";
import { availableBusinessLinks } from "./business-navigation-links";

test("shows only enabled modules the current person can access", () => {
  const links = availableBusinessLinks(["pedidos", "mesas", "gastos"], { "tables.write": true });
  expect(links.map((link) => link.key)).toEqual(["mesas"]);
});

test("keeps configuration available to authorized setup roles and not to operators", () => {
  expect(
    availableBusinessLinks(["pedidos"], { "team.manage": true }).map((link) => link.key),
  ).toEqual(["configuracion"]);
  for (const permission of ["devices.authorize", "devices.revoke"]) {
    expect(availableBusinessLinks([], { [permission]: true }).map((link) => link.key)).toEqual([
      "configuracion",
    ]);
  }
  expect(
    availableBusinessLinks(["pedidos"], { "orders.write": true }).map((link) => link.key),
  ).toEqual(["pedidos"]);
});
