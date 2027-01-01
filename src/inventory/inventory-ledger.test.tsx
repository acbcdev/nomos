import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { InventoryLedger, ItemFicha } from "./inventory-ledger";
import type {
  Business,
  InventoryAdjustment,
  InventoryItem,
  InventoryMovement,
} from "./inventory-model";
import type { InventoryDraft } from "./storage";

const business: Business = {
  id: "biz-1",
  name: "Café Laurel",
  enabled_modules: ["inventario"],
  currency: "COP",
  locale: "es-CO",
  time_zone: "America/Bogota",
};

const items: InventoryItem[] = [
  {
    id: "flour",
    name: "Harina",
    item_kind: "ingredient",
    base_unit: "g",
    quantity_on_hand: 2000,
    product_id: null,
    active: true,
  },
  {
    id: "milk",
    name: "Leche",
    item_kind: "ingredient",
    base_unit: "ml",
    quantity_on_hand: 0,
    product_id: null,
    active: true,
  },
];

test("InventoryLedger combina borradores, entradas y ajustes ordenados por hora y permite filtrar por artículo", () => {
  const now = new Date();
  const oneHourAgo = new Date(now.getTime() - 3_600_000).toISOString();
  const twoDaysAgo = new Date(now.getTime() - 2 * 86_400_000).toISOString();

  const drafts: InventoryDraft[] = [
    {
      operationId: "draft-1",
      businessId: "biz-1",
      deviceId: "dev-1",
      actorId: "actor-1",
      itemId: "milk",
      movementKind: "manual_entry",
      quantity: 500,
      unit: "ml",
      packageCount: null,
      packageContent: null,
      packageUnit: null,
      amount: null,
      recordedAt: now.toISOString(),
      status: "pending",
    },
  ];
  const movements: InventoryMovement[] = [
    {
      operation_id: "mov-1",
      item_id: "flour",
      item_name: "Harina",
      movement_kind: "purchase",
      quantity_base: 2000,
      purchase_amount_minor_units: "12000",
      operational_day: "2026-12-08",
      created_at: twoDaysAgo,
    },
  ];
  const adjustments: InventoryAdjustment[] = [
    {
      operation_id: "adj-1",
      item_id: "flour",
      item_name: "Harina",
      device_id: "dev-1",
      kind: "loss",
      quantity: 250,
      reason: "Humedad",
      returned_item_id: null,
      created_at: oneHourAgo,
    },
  ];

  const onSyncDraft = vi.fn<(draft: InventoryDraft) => void>();
  const { rerender } = render(
    <InventoryLedger
      business={business}
      items={items}
      movements={movements}
      adjustments={adjustments}
      drafts={drafts}
      online
      working={false}
      onSyncDraft={onSyncDraft}
    />,
  );

  // Today section has draft (newest) + adjustment
  const today = screen.getByRole("region", { name: /Hoy/ });
  const todayRows = within(today).getAllByRole("listitem");
  expect(todayRows).toHaveLength(2);
  expect(within(todayRows[0]!).getByText("Leche")).toBeVisible();
  expect(within(todayRows[0]!).getByText("Por sincronizar")).toBeVisible();
  expect(within(todayRows[1]!).getByText("Harina")).toBeVisible();
  expect(within(todayRows[1]!).getByText("− 250 g")).toBeVisible();

  fireEvent.click(within(todayRows[0]!).getByRole("button", { name: "Sincronizar" }));
  expect(onSyncDraft).toHaveBeenCalledWith(drafts[0]);

  // Filtering to selected item hides Milk draft
  rerender(
    <InventoryLedger
      business={business}
      items={items}
      movements={movements}
      adjustments={adjustments}
      drafts={drafts}
      selectedItem={items[0]}
      online={false}
      working={false}
      onSyncDraft={onSyncDraft}
    />,
  );
  expect(screen.queryByText("Leche")).not.toBeInTheDocument();
  expect(screen.getAllByText("Harina")).toHaveLength(2);
});

test("ItemFicha muestra existencias o agotado y explica el permiso faltante para ajustar", () => {
  const onOpenEntry = vi.fn<(id: string) => void>();
  const onOpenAdjust = vi.fn<(id: string) => void>();
  const onClear = vi.fn<() => void>();

  const { rerender } = render(
    <ItemFicha
      item={items[1]!}
      locale="es-CO"
      canRecord
      canAdjust={false}
      onOpenEntry={onOpenEntry}
      onOpenAdjust={onOpenAdjust}
      onClear={onClear}
    />,
  );
  expect(screen.getByText("Agotado")).toBeVisible();
  expect(screen.queryByRole("button", { name: "Ajustar" })).not.toBeInTheDocument();
  expect(screen.getByText(/Registrar mermas y devoluciones físicas/)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Registrar entrada" }));
  expect(onOpenEntry).toHaveBeenCalledWith("milk");
  fireEvent.click(screen.getByRole("button", { name: "Ver todo" }));
  expect(onClear).toHaveBeenCalled();

  rerender(
    <ItemFicha
      item={items[0]!}
      locale="es-CO"
      canRecord
      canAdjust
      onOpenEntry={onOpenEntry}
      onOpenAdjust={onOpenAdjust}
      onClear={onClear}
    />,
  );
  expect(screen.getByText("2.000 g")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Ajustar" }));
  expect(onOpenAdjust).toHaveBeenCalledWith("flour");
});
