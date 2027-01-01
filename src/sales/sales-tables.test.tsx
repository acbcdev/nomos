import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SalesTables } from "./sales-tables";
import type { TableView } from "./table-views";

const tables: TableView[] = [
  { id: "m1", name: "Mesa 1", status: "available", attention: "available", accounts: [] },
  { id: "m9", name: "Mesa 9", status: "occupied", attention: "release", accounts: [] },
  {
    id: "m2",
    name: "Mesa 2",
    status: "occupied",
    attention: "deliver",
    accounts: [{ id: "ana", name: "Ana", paid: true, attention: "deliver" }],
  },
];

function renderTables(overrides: Partial<Parameters<typeof SalesTables>[0]> = {}) {
  const props = {
    tables,
    accountId: "",
    preferredTableId: "",
    isOnline: true,
    working: false,
    canOpenAccount: true,
    accountBlockReason: "Abre caja para atender o abrir cuentas.",
    createTableForm: <button>Crear mesa</button>,
    onOpenAccount: vi.fn(),
    onSelectAccount: vi.fn(),
    onReleaseTable: vi.fn(),
    ...overrides,
  };
  return { ...render(<SalesTables {...props} />), ...props };
}

const tab = (name: string) => screen.getByRole("tab", { name });
const panel = () => within(screen.getByRole("tabpanel"));

describe("SalesTables", () => {
  it("shares the same table and account across all three tabs", () => {
    const view = renderTables({ accountId: "ana" });
    expect(tab("Plano")).toHaveAttribute("aria-selected", "true");
    fireEvent.click(panel().getByRole("button", { name: /^Mesa 2/ }));
    expect(panel().getByText("Pagada · por entregar")).toBeVisible();
    fireEvent.click(tab("Ronda"));
    expect(panel().getByRole("button", { name: /^Mesa 2/ })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    fireEvent.click(tab("Foco"));
    expect(panel().getByRole("combobox", { name: "Mesa en foco" })).toHaveValue("m2");
    const continueAccount = panel().getByRole("button", { name: "Atender cuenta de Ana" });
    expect(continueAccount).toHaveTextContent("Continuar");
    expect(view.onSelectAccount).not.toHaveBeenCalled();
    fireEvent.click(continueAccount);
    expect(view.onSelectAccount).toHaveBeenCalledWith("ana");
    fireEvent.change(panel().getByRole("combobox"), { target: { value: "m1" } });
    fireEvent.click(tab("Plano"));
    expect(panel().getByRole("button", { name: /^Mesa 1/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    fireEvent.click(panel().getByRole("button", { name: "Nueva cuenta en mesa" }));
    expect(view.onOpenAccount).toHaveBeenCalledWith("m1");
  });

  it("supports keyboard tab switching and two ways of ordering the round", async () => {
    renderTables();
    tab("Plano").focus();
    fireEvent.keyDown(tab("Plano"), { key: "ArrowRight" });
    await waitFor(() => expect(tab("Ronda")).toHaveFocus());
    expect(tab("Ronda")).toHaveAttribute("aria-selected", "true");
    expect(
      within(panel().getAllByRole("listitem")[0]).getByRole("button", { name: /^Mesa 2/ }),
    ).toBeVisible();
    fireEvent.change(panel().getByRole("combobox", { name: "Orden de mesas" }), {
      target: { value: "name" },
    });
    expect(
      within(panel().getAllByRole("listitem")[0]).getByRole("button", { name: /^Mesa 1/ }),
    ).toBeVisible();
  });

  it("places tables by area and cell, leaving the rest apart", () => {
    renderTables({
      tables: [{ ...tables[0], area: "Terraza", grid_col: 2, grid_row: 1 }, tables[1]],
    });
    const terrace = within(panel().getByRole("region", { name: "Terraza" }));
    expect(terrace.getByRole("button", { name: /^Mesa 1/ }).closest("li")).toHaveStyle({
      gridColumn: "2",
    });
    const rest = within(panel().getByRole("region", { name: "Sin ubicar" }));
    expect(rest.getByRole("button", { name: /^Mesa 9/ })).toBeVisible();
  });

  it("does not offer release offline or when a table still has service pending", () => {
    const view = renderTables({ isOnline: false, canOpenAccount: false, preferredTableId: "m9" });
    expect(panel().getByRole("button", { name: "Liberar mesa" })).toBeDisabled();
    expect(panel().queryByRole("button", { name: "Nueva cuenta en mesa" })).not.toBeInTheDocument();
    expect(screen.getByText(/copia offline/)).toBeVisible();
    fireEvent.click(panel().getByRole("button", { name: /^Mesa 2/ }));
    expect(panel().getByRole("button", { name: "Liberar mesa" })).toBeDisabled();
    expect(view.onReleaseTable).not.toHaveBeenCalled();
  });
});
