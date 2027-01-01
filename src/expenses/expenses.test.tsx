import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import type { LocalDeviceAuthorization } from "@/devices/local-authorization";
import {
  buildExpenseEntries,
  narrowExpenses,
  pageNumbersFor,
  syncDrafts,
  type ExpenseBusiness,
  type ExpenseEntry,
  type SyncedExpense,
} from "./expense-views";
import { ExpenseDetail } from "./expense-detail";
import { ExpenseForm } from "./expense-form";
import { ExpensesHistory } from "./expenses-history";
import type { ExpenseDraft } from "./storage";

const business: ExpenseBusiness = {
  id: "biz-1",
  name: "Café Laurel",
  currency: "COP",
  locale: "es-CO",
  time_zone: "America/Bogota",
  enabled_modules: ["gastos", "inventario"],
};

const authorization: LocalDeviceAuthorization = {
  businessId: "biz-1",
  deviceId: "dev-1",
  authorizationId: "auth-1",
  name: "Mostrador",
  expiresAt: Date.now() + 3_600_000,
  status: "authorized",
  authorizedUsers: [
    {
      id: "actor-1",
      email: "camila@laurel.co",
      permissions: { "expenses.write": true, "cash.collect": true, "inventory.write": true },
    },
  ],
  snapshot: {},
};

test("buildExpenseEntries combina borradores y sincronizados y pageNumbersFor resume páginas", () => {
  const now = new Date().toISOString();
  const drafts: ExpenseDraft[] = [
    {
      operationId: "d1",
      businessId: "biz-1",
      deviceId: "dev-1",
      actorId: "actor-1",
      amount: "21000",
      description: "Azúcar",
      recordedAt: now,
      receipt: null,
      cashRegisterId: null,
      cashOperationId: null,
      status: "pending",
    },
  ];
  const rows: SyncedExpense[] = [
    {
      operation_id: "s1",
      amount_minor_units: "48000",
      description: "Panadería Norte",
      receipt_path: "biz-1/s1",
      recorded_at: "2026-12-09T14:00:00Z",
      operational_day: "2026-12-09",
      created_by: "actor-1",
    },
  ];
  const entries = buildExpenseEntries({ rows, drafts, links: [], business });
  expect(entries).toHaveLength(2);
  expect(entries[0]?.pending).toBe(true);
  expect(narrowExpenses(entries, "azucar", "pending")).toHaveLength(1);
  expect(narrowExpenses(entries, "", "noreceipt")).toHaveLength(1);
  expect(pageNumbersFor(5, 12)).toEqual([0, "…", 4, 5, 6, "…", 11]);
});

test("ExpenseForm muestra vista previa de caja al marcar pago desde caja y valida importe", () => {
  const storeDraft = vi.fn<() => Promise<void>>().mockResolvedValue();
  const syncDraft = vi.fn<() => Promise<void>>().mockResolvedValue();
  const run = vi.fn<(action: () => Promise<string>) => Promise<void>>(async (fn) => {
    await fn();
  });

  render(
    <ExpenseForm
      business={business}
      authorization={authorization}
      actorId="actor-1"
      permissions={{ "expenses.write": true, "cash.collect": true }}
      cashRegisterId="reg-1"
      cashExpectedMinor={262500n}
      online
      working={false}
      run={run}
      storeDraft={storeDraft}
      syncDraft={syncDraft}
    />,
  );

  fireEvent.change(screen.getByLabelText("Importe (COP)"), { target: { value: "48000" } });
  fireEvent.click(screen.getByLabelText("Pagado desde la caja abierta"));
  expect(screen.getByText(/262\.500/)).toBeVisible();
  expect(screen.getByText(/214\.500/)).toBeVisible();
});

test("ExpenseForm avisa que el gasto quedó guardado y por qué no sincronizó", async () => {
  const storeDraft = vi.fn<() => Promise<void>>().mockResolvedValue();
  const syncDraft = vi
    .fn<() => Promise<void>>()
    .mockRejectedValue({ message: "La caja no está abierta" });
  let failure: unknown;
  const run = vi.fn<(action: () => Promise<string>) => Promise<void>>(async (fn) => {
    await fn().catch((cause: unknown) => (failure = cause));
  });

  render(
    <ExpenseForm
      business={business}
      authorization={authorization}
      actorId="actor-1"
      permissions={{ "expenses.write": true }}
      cashRegisterId={null}
      cashExpectedMinor={null}
      online
      working={false}
      run={run}
      storeDraft={storeDraft}
      syncDraft={syncDraft}
    />,
  );

  fireEvent.change(screen.getByLabelText("Importe (COP)"), { target: { value: "48000" } });
  fireEvent.change(screen.getByLabelText("Concepto"), { target: { value: "Azúcar" } });
  fireEvent.click(screen.getByRole("button", { name: "Guardar gasto" }));

  await vi.waitFor(() =>
    expect(failure).toHaveProperty(
      "message",
      "Gasto guardado en este celular, no lo registres de nuevo. Falló la sincronización: La caja no está abierta",
    ),
  );
  expect(storeDraft).toHaveBeenCalledTimes(1);
  expect(syncDraft).toHaveBeenCalledTimes(1);
});

test("syncDrafts intenta todos los gastos aunque uno sea rechazado", async () => {
  const drafts = [{ operationId: "a" }, { operationId: "b" }] as ExpenseDraft[];
  const sync = vi
    .fn<(draft: ExpenseDraft) => Promise<void>>()
    .mockRejectedValueOnce({ message: "La caja no está abierta" })
    .mockResolvedValue();

  await expect(syncDrafts(drafts, sync)).rejects.toThrow(
    "Sin sincronizar: 1 de 2. La caja no está abierta",
  );
  expect(sync).toHaveBeenCalledTimes(2);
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
    receiptLabel: index % 2 === 0 ? "Comprobante adjunto" : null,
    receiptPath: index % 2 === 0 ? `biz-1/e-${index}` : null,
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

test("ExpenseDetail sugiere entradas con el mismo valor y permite vincular", () => {
  const entry: ExpenseEntry = {
    id: "e-1",
    amountMinor: "142000",
    concept: "Café en grano, 5 kg",
    recordedAt: "2026-12-10T13:10:00Z",
    operationalDay: "Hoy",
    pending: false,
    hasReceipt: true,
    receiptLabel: "Comprobante adjunto",
    receiptPath: "biz-1/e-1",
    cash: false,
    linkedPurchase: null,
  };
  const onLink = vi.fn<(expenseId: string, movementId: string) => void>();

  render(
    <ExpenseDetail
      entry={entry}
      business={business}
      inventoryPermission
      unlinkedMovements={[
        {
          operation_id: "m-other",
          item_name: "Azúcar",
          quantity_base: 5000,
          purchase_amount_minor_units: "21000",
          operational_day: "2026-12-10",
        },
        {
          operation_id: "m-match",
          item_name: "Café en grano",
          quantity_base: 5000,
          purchase_amount_minor_units: "142000",
          operational_day: "2026-12-10",
        },
      ]}
      online
      working={false}
      onNewExpense={() => {}}
      onOpenReceipt={() => {}}
      onSyncEntry={() => {}}
      onLink={onLink}
    />,
  );

  expect(screen.getByText("Mismo valor")).toBeVisible();
  const rows = screen.getAllByRole("listitem");
  expect(within(rows[0]!).getByText(/Café en grano/)).toBeVisible();
  fireEvent.click(within(rows[0]!).getByRole("button", { name: "Vincular" }));
  expect(onLink).toHaveBeenCalledWith("e-1", "m-match");
});
