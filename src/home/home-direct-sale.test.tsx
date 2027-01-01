import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { HomeDirectSale } from "./home-direct-sale";
import type { HomeBusiness, HomeProduct } from "./home-view";

const business: HomeBusiness = {
  id: "biz-1",
  name: "Café Laurel",
  locale: "es-CO",
  time_zone: "America/Bogota",
  enabled_modules: ["pedidos", "mesas"],
  currency: "COP",
};

const products: HomeProduct[] = [
  { id: "p-1", name: "Latte", price_minor_units: "10500", sale_mode: "quantity" },
  { id: "p-2", name: "Pandebono", price_minor_units: "3500", sale_mode: "quantity" },
];

test("groups repeated products in a direct account and collects via cash keypad", async () => {
  const onCollect = vi.fn().mockResolvedValue({ ok: true, message: "Cobro registrado." });

  render(
    <HomeDirectSale
      business={business}
      products={products}
      online
      onClose={vi.fn()}
      onCollect={onCollect}
    />,
  );

  const catalog = within(screen.getByRole("group", { name: "Productos disponibles" }));
  fireEvent.click(catalog.getByRole("button", { name: /Latte/ }));
  fireEvent.click(catalog.getByRole("button", { name: /Latte/ }));
  fireEvent.click(catalog.getByRole("button", { name: /Pandebono/ }));

  expect(screen.getByText(/2 × Latte/)).toBeVisible();
  expect(screen.getByText(/1 × Pandebono/)).toBeVisible();

  fireEvent.click(screen.getByRole("button", { name: "Cobrar" }));
  fireEvent.click(screen.getByRole("button", { name: "Exacto" }));
  fireEvent.click(screen.getByRole("button", { name: "Cobrar exacto" }));

  await waitFor(() =>
    expect(onCollect).toHaveBeenCalledWith({
      items: [
        { productId: "p-1", quantity: 2 },
        { productId: "p-2", quantity: 1 },
      ],
      receivedMinor: "24500",
    }),
  );
  expect(screen.getByRole("status")).toHaveTextContent("Cobro registrado.");
});

test("sells offline, in cash only", () => {
  render(
    <HomeDirectSale
      business={business}
      products={products}
      online={false}
      payment={{ methods: ["nequi"], nequi: "300", breb: "" }}
      onClose={vi.fn()}
      onCollect={vi.fn()}
    />,
  );

  fireEvent.click(screen.getByRole("button", { name: /Latte/ }));
  fireEvent.click(screen.getByRole("button", { name: "Cobrar" }));
  expect(screen.getByRole("button", { name: "Exacto" })).toBeVisible();
  expect(screen.queryByText("Nequi")).not.toBeInTheDocument();
});
