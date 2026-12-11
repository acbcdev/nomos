import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { BusinessNavigation } from "./BusinessNavigation";
import { availableBusinessLinks } from "./business-navigation-links";

const links = availableBusinessLinks(["pedidos", "mesas", "inventario", "gastos"], {
  "orders.write": true,
  "tables.write": true,
  "inventory.write": true,
});

test("abre el área activa y permite desplegar ambas sin perder el destino actual", () => {
  const { rerender } = render(<BusinessNavigation links={links} active="mesas" />);
  const operations = screen.getByRole("button", { name: "Operación" });
  const administration = screen.getByRole("button", { name: "Administración" });
  expect(operations).toHaveAttribute("aria-expanded", "true");
  expect(administration).toHaveAttribute("aria-expanded", "false");
  const tables = screen.getByRole("link", { name: "Mesas" });
  expect(tables).toHaveAttribute("href", "/ventas#mesas");
  expect(tables).toHaveAttribute("aria-current", "page");

  fireEvent.click(administration);
  expect(operations).toHaveAttribute("aria-expanded", "true");
  expect(administration).toHaveAttribute("aria-expanded", "true");
  expect(screen.getByRole("link", { name: "Inventario" })).toBeVisible();
  expect(screen.queryByRole("link", { name: "Gastos" })).not.toBeInTheDocument();

  rerender(<BusinessNavigation links={links} active="inventario" />);
  expect(screen.getByRole("link", { name: "Inventario" })).toHaveAttribute("aria-current", "page");
});

test("no muestra áreas vacías ni revela destinos no autorizados", () => {
  render(
    <BusinessNavigation links={links.filter((link) => link.key === "mesas")} active="inicio" />,
  );
  expect(screen.getByRole("link", { name: "Inicio" })).toHaveAttribute("aria-current", "page");
  expect(screen.getByRole("link", { name: "Mesas" })).toBeVisible();
  expect(screen.queryByRole("button", { name: "Administración" })).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Pedidos" })).not.toBeInTheDocument();
});
