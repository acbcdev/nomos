import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, test } from "vitest";
import { HomeDirectSales } from "./home-direct-sales";
import type { HomeBusiness } from "./home-view";

const business = {
  id: "biz-1",
  currency: "COP",
  locale: "es-CO",
  time_zone: "America/Bogota",
} as HomeBusiness;
const ticket = (n: number) => ({
  id: `a-${n}`,
  paid_at: "2026-12-10T16:05:00Z",
  summary: `2 × Latte ${n}`,
  method: n === 1 ? "nequi" : "efectivo",
  total_minor_units: "10000",
});

test("lista los tickets del turno con su medio y el total", () => {
  render(<HomeDirectSales tickets={[1, 2, 3, 4].map(ticket)} business={business} />);
  const section = screen.getByRole("region", { name: "Ventas directas" });
  const text = () => section.textContent!.replaceAll(/\s/g, " ");

  expect(text()).toContain("4 tickets · $ 40.000");
  expect(text()).toContain("11:05");
  expect(within(section).getByText("Nequi")).toBeVisible();
  expect(within(section).getAllByRole("listitem")).toHaveLength(3);
  fireEvent.click(screen.getByRole("button", { name: "Ver los 4" }));
  expect(within(section).getAllByRole("listitem")).toHaveLength(4);
});

test("sin tickets, explica qué queda en la lista y no muestra un total en cero", () => {
  render(<HomeDirectSales tickets={[]} business={business} />);
  const section = screen.getByRole("region", { name: "Ventas directas" });

  expect(within(section).getByText("Sin ventas directas en este turno")).toBeVisible();
  expect(section).not.toHaveTextContent("0 tickets");
});
