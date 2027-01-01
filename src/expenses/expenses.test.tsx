import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import type { PendingOperation } from "@/sync/outbox";
import { copyWith } from "@/test/business-copy";
import { ExpenseForm } from "./expense-form";
import {
  dayTotalsFor,
  expensesView,
  narrowExpenses,
  pageNumbersFor,
  type ExpenseBusiness,
  type ExpenseEntry,
} from "./expense-views";
import { ExpensesHistory } from "./expenses-history";
import type { NewExpense } from "./use-expenses";

const business: ExpenseBusiness = {
  id: "biz",
  name: "Café Laurel",
  currency: "COP",
  locale: "es-CO",
  time_zone: "America/Bogota",
  enabled_modules: ["gastos", "inventario"],
};

const copy = copyWith({
  operations: [
    { id: "o1", recorded_at: "2026-12-09T14:00:00Z", operational_day: "2026-12-09" },
    { id: "o2", recorded_at: "2026-12-09T15:00:00Z", operational_day: "2026-12-09" },
  ],
  expenses: [
    { id: "e1", operation_id: "o1", amount: 48000, description: "Café", receipt_path: "biz/e1" },
  ],
  inventory_items: [{ id: "i1", name: "Café en grano", unit: "g", active: true }],
  inventory_movements: [
    {
      id: "m1",
      operation_id: "o2",
      inventory_item_id: "i1",
      type: "purchase",
      quantity: 5000,
      cost: 48000,
      expense_id: null,
    },
  ],
});
const operation = (id: string, type: string, data: object, error?: string) =>
  ({
    id,
    type,
    data,
    error,
    businessId: "biz",
    userId: "u1",
    recordedAt: "2026-12-09T16:00:00Z",
  }) as unknown as PendingOperation;

test("junta lo guardado y lo pendiente, y separa lo que el servidor no aceptó", () => {
  const view = expensesView(
    copy,
    [
      operation("e2", "expense.create", {
        amount: 21000,
        description: "Azúcar",
        receipt_path: "biz/e2",
      }),
      operation("e3", "expense.create", { amount: 1, description: "Hielo" }, "Permiso requerido"),
    ],
    new Map([["e2", "recibo.pdf"]]),
  );
  expect(view.expenses.map(({ id, pending }) => [id, pending])).toEqual([
    ["e2", true],
    ["e1", false],
  ]);
  expect(view.expenses[0]!.waitingReceipt).toBe("recibo.pdf");
  expect(view.rejected).toEqual([{ id: "e3", concept: "Hielo", reason: "Permiso requerido" }]);
  expect(Object.values(dayTotalsFor(view.expenses))).toEqual([{ count: 2, amount: BigInt(69000) }]);
  expect(narrowExpenses(view.expenses, "azucar", "pending")).toHaveLength(1);
  expect(pageNumbersFor(5, 12)).toEqual([0, "…", 4, 5, 6, "…", 11]);
});

test("un vínculo recién registrado ya se ve y la entrada deja de ofrecerse", () => {
  expect(expensesView(copy, []).unlinkedEntries).toMatchObject([{ id: "m1", cost: "48000" }]);
  const view = expensesView(copy, [
    operation("l1", "expense.link", { expense_id: "e1", inventory_movement_id: "m1" }),
  ]);
  expect(view.expenses[0]!.linkedPurchase).toMatch(/^Café en grano · 5[.]?000 g$/);
  expect(view.unlinkedEntries).toEqual([]);
});

test("el formulario anticipa el efectivo, guarda y queda listo para el siguiente gasto", async () => {
  const save = vi.fn<(expense: NewExpense) => Promise<void>>().mockResolvedValue();
  render(
    <ExpenseForm
      business={business}
      concepts={["Café"]}
      cash={{ expected: BigInt(262500) }}
      canPayFromCash
      save={save}
    />,
  );
  const amount = screen.getByLabelText("Importe (COP)");
  fireEvent.click(screen.getByRole("button", { name: "Guardar gasto" }));
  expect(screen.getByRole("alert")).toHaveTextContent("importe mayor que cero");

  fireEvent.change(amount, { target: { value: "48000" } });
  fireEvent.change(screen.getByLabelText("Concepto"), { target: { value: " Azúcar " } });
  fireEvent.click(screen.getByLabelText("Pagado desde la caja abierta"));
  expect(screen.getByText(/262\.500.*214\.500/)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: /Guardar gasto · .*48\.000/ }));

  await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Guardado: Azúcar."));
  expect(save).toHaveBeenCalledExactlyOnceWith({
    amount: BigInt(48000),
    description: "Azúcar",
    cash: true,
    file: null,
  });
  expect(amount).toHaveValue("");
  expect(amount).toHaveFocus();
});

test("si no se pudo guardar conserva lo escrito", async () => {
  const save = vi.fn<(expense: NewExpense) => Promise<void>>().mockRejectedValue(new Error("x"));
  render(
    <ExpenseForm
      business={business}
      concepts={[]}
      cash={null}
      canPayFromCash={false}
      save={save}
    />,
  );
  fireEvent.change(screen.getByLabelText("Importe (COP)"), { target: { value: "48000" } });
  fireEvent.change(screen.getByLabelText("Concepto"), { target: { value: "Azúcar" } });
  fireEvent.click(screen.getByRole("button", { name: /Guardar gasto/ }));
  expect(await screen.findByRole("alert")).toHaveTextContent("No se pudo guardar");
  expect(screen.getByLabelText("Concepto")).toHaveValue("Azúcar");
});

test("ExpensesHistory filtra, pagina con Barra y selecciona un gasto", () => {
  const entries: ExpenseEntry[] = Array.from({ length: 14 }, (_, index) => ({
    id: `e-${index}`,
    amountMinor: String((index + 1) * 1000),
    concept: index === 0 ? "Café en grano" : `Gasto ${index}`,
    recordedAt: `2026-12-10T${String(10 + (index % 10)).padStart(2, "0")}:00:00Z`,
    operationalDay: "Hoy",
    pending: index === 1,
    hasReceipt: index % 2 === 0,
    waitingReceipt: null,
    cash: false,
    linkedPurchase: null,
  }));
  const onSelect = vi.fn<(id: string) => void>();

  render(
    <ExpensesHistory entries={entries} business={business} selectedId="e-0" onSelect={onSelect} />,
  );

  expect(screen.getByRole("status")).toHaveTextContent("1–14 de 14 gastos");
  fireEvent.change(screen.getByLabelText("Mostrar"), { target: { value: "10" } });
  expect(screen.getByRole("status")).toHaveTextContent("1–10 de 14 gastos");
  fireEvent.click(screen.getByRole("button", { name: "Página 2" }));
  expect(screen.getByRole("status")).toHaveTextContent("11–14 de 14 gastos");

  const filterGroup = screen.getByRole("group", { name: "Filtrar gastos" });
  fireEvent.click(within(filterGroup).getByRole("button", { name: /Por sincronizar/ }));
  expect(screen.getAllByRole("listitem")).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: /Gasto 1/ }));
  expect(onSelect).toHaveBeenCalledWith("e-1");
});
