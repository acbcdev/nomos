import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import type { InventoryItem } from "./inventory-model";
import { InventoryStock } from "./inventory-stock";

const item = (id: string, name: string, quantity: number): InventoryItem => ({
  id,
  name,
  quantity,
  kind: "ingredient",
  unit: "g",
  productId: null,
  active: true,
  lastPackage: null,
});

test("busca sin acentos, filtra y deja reponer solo lo agotado o en negativo", () => {
  const onReplenish = vi.fn<(id: string) => void>();
  const onInspect = vi.fn<(id: string) => void>();
  render(
    <InventoryStock
      items={[item("milk", "Leche", 6), item("coffee", "Café", 0), item("salt", "Sal", -2)]}
      locale="es-CO"
      onInspect={onInspect}
      onReplenish={onReplenish}
      onAddItem={vi.fn()}
    />,
  );
  expect(screen.getAllByRole("button", { name: /^Reponer/ })).toHaveLength(2);
  fireEvent.click(screen.getByRole("button", { name: "Reponer Café" }));
  expect(onReplenish).toHaveBeenCalledWith("coffee");

  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "cafe" } });
  expect(screen.getAllByRole("listitem")).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "Café 0 g" }));
  expect(onInspect).toHaveBeenCalledWith("coffee");
  fireEvent.click(screen.getByRole("button", { name: "Con existencias" }));
  expect(screen.getByText(/No encontramos artículos/)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Limpiar filtros" }));
  expect(screen.getAllByRole("listitem")).toHaveLength(3);
});

test("sin artículos ofrece añadir el primero", () => {
  const onAddItem = vi.fn();
  render(
    <InventoryStock
      items={[]}
      locale="es-CO"
      onInspect={vi.fn()}
      onReplenish={vi.fn()}
      onAddItem={onAddItem}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Añadir el primer artículo" }));
  expect(onAddItem).toHaveBeenCalled();
});
