import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { InventoryWorkspace, type InventoryWorkspaceProps } from "./inventory-workspace";
import type { BackendClient } from "@/business/business-types";
import type { Feedback, InventoryItem } from "./inventory-model";

const item: InventoryItem = {
  id: "item-1",
  name: "Harina de trigo",
  item_kind: "ingredient",
  base_unit: "g",
  quantity_on_hand: 1500,
  active: true,
  product_id: null,
};

const fakeClient = {
  rpc: vi.fn().mockResolvedValue({ data: [], error: null }),
  from: vi.fn().mockReturnValue({
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    order: vi.fn().mockResolvedValue({ data: [], error: null }),
  }),
} as unknown as BackendClient;

const feedback: Feedback = {
  working: false,
  online: true,
  perform: async (task) => {
    await task();
  },
  fail: vi.fn(),
  confirm: vi.fn(),
};

function makeData(): InventoryWorkspaceProps["data"] {
  return {
    loading: false,
    loadError: "",
    offlineSnapshotMissing: false,
    session: { user: { id: "user-1", email: "ana@example.com" } },
    business: {
      id: "biz-1",
      name: "Café Laurel",
      accent: "cuaderno",
      currency: "COP",
      locale: "es-CO",
      time_zone: "America/Bogota",
      enabled_modules: ["inventario"],
    },
    permissions: { "inventory.write": true, "inventory.adjust": true },
    authorization: {
      businessId: "biz-1",
      deviceId: "dev-1",
      authorizationId: "auth-1",
      name: "Caja 1",
      status: "authorized",
      expiresAt: Date.now() + 60_000,
      authorizedUsers: [
        {
          id: "user-1",
          email: "ana@example.com",
          permissions: { "inventory.write": true, "inventory.adjust": true },
        },
      ],
      snapshot: { business: null },
    },
    authorizationExpired: false,
    actor: "user-1",
    items: [item],
    products: [],
    inventoryRecipes: [],
    productRecipeLinks: [],
    allocations: [],
    movements: [],
    adjustments: [],
    returnableItems: [],
    expenses: [],
    links: [],
    drafts: [],
    load: vi.fn().mockResolvedValue(undefined),
    refreshDrafts: vi.fn().mockResolvedValue(undefined),
    syncDraft: vi.fn().mockResolvedValue(undefined),
  } as unknown as InventoryWorkspaceProps["data"];
}

test("keeps main ledger view clean without inline entry or administration", () => {
  render(
    <InventoryWorkspace
      client={fakeClient}
      data={makeData()}
      feedback={feedback}
      view="ledger"
      selectedItemId={null}
      onSelectItem={vi.fn()}
      onOpenEntry={vi.fn()}
      onOpenAdjust={vi.fn()}
      onExitAdmin={vi.fn()}
    />,
  );

  expect(screen.getByText("Harina de trigo")).toBeVisible();
  expect(screen.queryByText("Administración y ajustes")).not.toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "Registrar entrada" })).not.toBeInTheDocument();
});

test("shows administration view with back button when view is admin", () => {
  const onExitAdmin = vi.fn();
  render(
    <InventoryWorkspace
      client={fakeClient}
      data={makeData()}
      feedback={feedback}
      view="admin"
      selectedItemId={null}
      onSelectItem={vi.fn()}
      onOpenEntry={vi.fn()}
      onOpenAdjust={vi.fn()}
      onExitAdmin={onExitAdmin}
    />,
  );

  expect(screen.getByRole("heading", { name: "Administración" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Volver al inventario" }));
  expect(onExitAdmin).toHaveBeenCalledTimes(1);
});

test("opens entry and adjust triggers from item ficha with the inspected item id", () => {
  const onOpenEntry = vi.fn();
  const onOpenAdjust = vi.fn();
  render(
    <InventoryWorkspace
      client={fakeClient}
      data={makeData()}
      feedback={feedback}
      view="ledger"
      selectedItemId="item-1"
      onSelectItem={vi.fn()}
      onOpenEntry={onOpenEntry}
      onOpenAdjust={onOpenAdjust}
      onExitAdmin={vi.fn()}
    />,
  );

  fireEvent.click(screen.getByRole("button", { name: "Registrar entrada" }));
  expect(onOpenEntry).toHaveBeenCalledWith("item-1");

  fireEvent.click(screen.getByRole("button", { name: "Ajustar" }));
  expect(onOpenAdjust).toHaveBeenCalledWith("item-1");
});
