import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { InventoryStock } from "./inventory-stock";
import type { InventoryItemSnapshot } from "./storage";

const items: InventoryItemSnapshot[] = [
  {
    id: "milk",
    name: "Leche",
    item_kind: "ingredient",
    base_unit: "l",
    quantity_on_hand: 6,
    product_id: null,
    active: true,
  },
  {
    id: "coffee",
    name: "Café",
    item_kind: "ingredient",
    base_unit: "g",
    quantity_on_hand: 0,
    product_id: null,
    active: true,
  },
  {
    id: "old",
    name: "Artículo retirado",
    item_kind: "ingredient",
    base_unit: "g",
    quantity_on_hand: 0,
    product_id: null,
    active: false,
  },
];

test("prioriza el saldo en cero sin contar borradores ni artículos retirados", () => {
  const onReplenish = vi.fn<(id: string) => void>();
  const onInspect = vi.fn<(id: string) => void>();
  render(
    <InventoryStock
      items={items}
      pendingCount={2}
      online
      onInspect={onInspect}
      onReplenish={onReplenish}
    />,
  );
  expect(screen.getByRole("heading", { name: "1 artículo por reponer" })).toBeVisible();
  expect(screen.getByRole("link", { name: /2 por sincronizar/ })).toHaveAttribute(
    "href",
    "#entradas-pendientes",
  );
  const rows = screen.getAllByRole("listitem");
  expect(rows).toHaveLength(2);
  expect(within(rows[0]!).getAllByText("0 g")[0]).toBeVisible();
  expect(within(rows[1]!).getAllByText("6 l")[0]).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Reponer Café" }));
  expect(onReplenish).toHaveBeenCalledWith("coffee");
  fireEvent.click(screen.getByRole("button", { name: "Café" }));
  expect(onInspect).toHaveBeenCalledWith("coffee");
});

test("combina búsqueda sin acentos y filtro sin ofrecer reposición sin autorización", () => {
  render(<InventoryStock items={items} pendingCount={0} online={false} onInspect={() => {}} />);
  expect(screen.queryByRole("button", { name: "Reponer Café" })).not.toBeInTheDocument();
  expect(screen.getAllByText("Último saldo confirmado")).toHaveLength(2);
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "cafe" } });
  expect(screen.getAllByRole("listitem")).toHaveLength(1);
  expect(screen.getByRole("button", { name: "Café" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Con existencias" }));
  expect(screen.getByText(/No encontramos artículos/)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Limpiar filtros" }));
  expect(screen.getAllByRole("listitem")).toHaveLength(2);
});
