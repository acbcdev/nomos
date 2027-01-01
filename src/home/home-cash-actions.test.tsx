import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { HomeCashActions } from "./home-cash-actions";
import type { CashSummary } from "@/sales/sales-model";
import type { HomeBusiness } from "./read-home";

const business: HomeBusiness = {
  id: "biz-1",
  name: "Café Laurel",
  locale: "es-CO",
  time_zone: "America/Bogota",
  enabled_modules: ["pedidos", "mesas"],
  currency: "COP",
};

function makeSummary(overrides: Partial<CashSummary> = {}): CashSummary {
  return {
    register: {
      id: "reg-1",
      business_id: "biz-1",
      opening_amount_minor_units: "100000",
      opened_at: "2026-12-26T13:00:00Z",
      status: "open",
      closed_at: null,
      counted_amount_minor_units: null,
      expected_amount_minor_units: null,
      difference_minor_units: null,
      review_status: "complete",
      participating_device_ids: ["dev-1"],
      unresolved_device_ids: [],
      closure_review_reason: null,
    },
    expected_amount_minor_units: "150000",
    participants: [
      {
        device_id: "dev-1",
        name: "Caja 1",
        status: "authorized",
        finished_at: "2026-12-26T20:00:00Z",
      },
    ],
    movements: [],
    time_review_pending: false,
    refund_review_pending: false,
    ...overrides,
  };
}

test("records an inline cash movement when cash.collect is granted", async () => {
  const onRecordMovement = vi
    .fn()
    .mockResolvedValue({ ok: true, message: "Movimiento registrado." });
  const onCloseCash = vi.fn();

  render(
    <HomeCashActions
      summary={makeSummary()}
      business={business}
      permissions={{ "cash.collect": true, "cash.open": false }}
      online
      pendingCount={0}
      onRecordMovement={onRecordMovement}
      onCloseCash={onCloseCash}
    />,
  );

  expect(screen.getByText(/Cerrar la caja requiere «Abrir y preparar caja»/)).toBeVisible();

  fireEvent.click(screen.getByRole("button", { name: "Nuevo movimiento" }));
  fireEvent.change(screen.getByLabelText("Tipo"), { target: { value: "out" } });
  fireEvent.change(screen.getByLabelText(/Importe/), { target: { value: "12000" } });
  fireEvent.change(screen.getByLabelText("Concepto"), { target: { value: "Hielo" } });
  fireEvent.click(screen.getByRole("button", { name: "Guardar movimiento" }));

  await waitFor(() =>
    expect(onRecordMovement).toHaveBeenCalledWith({
      direction: "out",
      amountMinor: "12000",
      reason: "Hielo",
    }),
  );
  expect(screen.getByRole("status")).toHaveTextContent("Movimiento registrado.");
});

test("blocks closing cash when offline or with pending operations", () => {
  render(
    <HomeCashActions
      summary={makeSummary()}
      business={business}
      permissions={{ "cash.open": true, "cash.collect": false }}
      online={false}
      pendingCount={2}
      onRecordMovement={vi.fn()}
      onCloseCash={vi.fn()}
    />,
  );

  expect(screen.getByText(/Registrar movimientos requiere «Cobrar en efectivo»/)).toBeVisible();
  expect(screen.getByRole("button", { name: "Cerrar caja" })).toBeDisabled();
});

test("opens keypad and submits counted cash when closing register", async () => {
  const onCloseCash = vi.fn().mockResolvedValue({ ok: true, message: "Caja cerrada." });

  render(
    <HomeCashActions
      summary={makeSummary()}
      business={business}
      permissions={{ "cash.open": true, "cash.collect": true }}
      online
      pendingCount={0}
      onRecordMovement={vi.fn()}
      onCloseCash={onCloseCash}
    />,
  );

  fireEvent.click(screen.getByRole("button", { name: "Cerrar caja" }));
  fireEvent.click(screen.getByRole("button", { name: "Igual al esperado" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirmar cierre" }));

  await waitFor(() =>
    expect(onCloseCash).toHaveBeenCalledWith({
      countedMinor: "150000",
      lostDeviceReason: null,
    }),
  );
});
