import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { HomeUpcomingOrders } from "./home-upcoming-orders";

const business = {
  id: "biz-1",
  name: "Café",
  currency: "COP",
  locale: "es-CO",
  time_zone: "America/Bogota",
  enabled_modules: ["pedidos", "encargos"],
};
const order = (number: number, due_date: string) => ({
  id: `o-${number}`,
  number,
  customer_name: `Cliente ${number}`,
  customer_phone: "",
  due_date,
  due_time: "10:00:00",
  note: "",
  items: [],
  total_minor_units: "1000",
  advance_minor_units: "0",
  status: "pending" as const,
  delivered_at: null,
  methods: [],
});

test("muestra las tres próximas entregas y cuántas faltan en total", () => {
  render(
    <HomeUpcomingOrders
      business={business}
      orders={[1, 2, 3, 4].map((number) => order(number, "2026-12-11"))}
      now={new Date("2026-12-10T16:00:00Z")}
    />,
  );

  expect(screen.getByText("4")).toBeVisible();
  expect(screen.getByText("Cliente 1 · E-001 · mañana")).toBeVisible();
  expect(screen.queryByText(/Cliente 4/)).not.toBeInTheDocument();
});

test("sin encargos, lleva directo a anotar el primero", () => {
  render(<HomeUpcomingOrders business={business} orders={[]} now={new Date()} />);

  expect(screen.getByText("No hay encargos por entregar")).toBeVisible();
  expect(screen.getByRole("link", { name: "Anotar un encargo" })).toHaveAttribute(
    "href",
    "/encargos#nuevo",
  );
});
