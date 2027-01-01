import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { GestionPanel, MesasPlan } from "./home-panels";
import type { HomeBusiness, HomeView } from "./home-view";

const business = {
  id: "biz-1",
  name: "Café",
  currency: "COP",
  locale: "es-CO",
  time_zone: "America/Bogota",
  enabled_modules: ["pedidos", "mesas", "inventario", "gastos", "notas"],
} as HomeBusiness;
const modules = {
  links: [
    { key: "inventario", href: "/inventario" },
    { key: "gastos", href: "/gastos" },
    { key: "notas", href: "/notas" },
  ],
  stock: [],
  expenses: [],
  note: null,
  recipe: null,
} as unknown as HomeView;

test("sin mesas, lleva a crearlas", () => {
  render(<MesasPlan tables={[]} business={business} onSelect={() => {}} href="/ventas#mesas" />);

  expect(screen.getByRole("link", { name: "Crear mesas" })).toHaveAttribute(
    "href",
    "/configuracion#business-tables",
  );
  expect(screen.queryByRole("link", { name: "Ir a Mesas" })).not.toBeInTheDocument();
});

test("un módulo sin datos dice para qué sirve y cuál es su primer paso", () => {
  render(<GestionPanel data={modules} business={business} />);

  expect(screen.getByRole("link", { name: /Inventario.*Añadir artículo/ })).toHaveAttribute(
    "href",
    "/inventario#administracion",
  );
  expect(screen.getByRole("link", { name: /Gastos.*Registrar gasto/ })).toBeVisible();
  expect(screen.getByRole("link", { name: /Notas.*Escribir apunte/ })).toBeVisible();
});

test("con datos, el módulo vuelve a su resumen", () => {
  render(
    <GestionPanel
      data={{ ...modules, stock: [{ name: "Leche", unit: "l", quantity: 24 }] }}
      business={business}
    />,
  );

  expect(screen.getByRole("link", { name: /Leche 24 l/ })).toHaveAttribute("href", "/inventario");
  expect(screen.queryByText("Añadir artículo")).not.toBeInTheDocument();
});
