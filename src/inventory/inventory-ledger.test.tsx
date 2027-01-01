import { render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { InventoryLedger, ItemFicha } from "./inventory-ledger";
import type { InventoryItem, InventoryMovement } from "./inventory-model";

const business = { currency: "COP", locale: "es-CO", time_zone: "America/Bogota" };
const item: InventoryItem = {
  id: "flour",
  name: "Harina",
  kind: "ingredient",
  unit: "g",
  quantity: -250,
  productId: null,
  active: true,
  lastPackage: null,
};
const loss = (id: string, recordedAt: string): InventoryMovement => ({
  id,
  itemId: "flour",
  type: "loss",
  quantity: -250,
  cost: null,
  reason: "Humedad",
  expenseId: null,
  recordedAt,
  pending: false,
});

test("agrupa por el día del negocio, no por el de UTC, y dice cuándo no conoce la fecha", () => {
  render(
    <InventoryLedger
      business={business}
      items={[item]}
      // 11 at night of the 7th in Bogotá, already the 8th in UTC.
      movements={[loss("a", "2020-12-08T04:00:00Z"), loss("b", "")]}
    />,
  );
  expect(screen.getByRole("region", { name: /lun.*7.*dic/ })).toHaveTextContent("Merma · Humedad");
  expect(screen.getByRole("region", { name: /Registrados por otras personas/ })).toBeVisible();
});

test("la ficha explica un saldo negativo y el permiso que falta para ajustar", () => {
  render(
    <ItemFicha
      item={item}
      locale="es-CO"
      canAdjust={false}
      onOpenEntry={vi.fn()}
      onOpenAdjust={vi.fn()}
      onClear={vi.fn()}
    />,
  );
  expect(screen.getByText("-250 g")).toBeVisible();
  expect(screen.getByText(/Se vendió más de lo registrado/)).toBeVisible();
  expect(screen.queryByRole("button", { name: "Ajustar" })).not.toBeInTheDocument();
  expect(screen.getByText(/Registrar mermas y devoluciones físicas/)).toBeVisible();
});
