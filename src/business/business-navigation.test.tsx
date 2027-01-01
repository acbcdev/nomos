import { render, screen, within } from "@testing-library/react";
import { expect, test } from "vitest";
import { BusinessNavigation } from "./business-navigation";
import { availableBusinessLinks } from "./business-navigation-links";

const links = availableBusinessLinks(["pedidos", "mesas", "inventario", "gastos"], {
  "accounts.write": true,
  "tables.write": true,
  "inventory.write": true,
});

test("agrupa los destinos en Servicio y Gestión y marca el actual", () => {
  render(<BusinessNavigation links={links} active="mesas" />);
  const [service, management] = screen.getAllByRole("list");
  expect(
    within(service)
      .getAllByRole("link")
      .map((link) => link.textContent),
  ).toEqual(["Inicio", "Pedidos", "Mesas"]);
  expect(
    within(management)
      .getAllByRole("link")
      .map((link) => link.textContent),
  ).toEqual(["Inventario"]);
  const tables = screen.getByRole("link", { name: "Mesas" });
  expect(tables).toHaveAttribute("href", "/ventas#mesas");
  expect(tables).toHaveAttribute("aria-current", "page");
  expect(screen.getByRole("link", { name: "Inicio" })).not.toHaveAttribute("aria-current");
});

test("no muestra grupos vacíos ni revela destinos no autorizados", () => {
  render(
    <BusinessNavigation links={links.filter((link) => link.key === "mesas")} active="inicio" />,
  );
  expect(screen.getByRole("link", { name: "Inicio" })).toHaveAttribute("aria-current", "page");
  expect(screen.getByRole("link", { name: "Mesas" })).toBeVisible();
  expect(screen.queryByText("Gestión")).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Pedidos" })).not.toBeInTheDocument();
});
