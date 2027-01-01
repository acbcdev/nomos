import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, test } from "vitest";
import { CashMovementsList, CashOverview } from "./cash-breakdown";
import { summarizeCash, type CashSummary } from "./sales-model";

const business = { currency: "COP", locale: "es-CO", time_zone: "America/Bogota" };

const baseSummary: CashSummary = {
  register: {
    id: "reg-1",
    business_id: "biz-1",
    opening_amount_minor_units: "100000",
    opened_at: "2026-12-10T13:00:00Z",
    participating_device_ids: ["dev-1"],
    closed_at: null,
    expected_amount_minor_units: null,
    counted_amount_minor_units: null,
    difference_minor_units: null,
    review_status: "none",
    unresolved_device_ids: [],
    closure_review_reason: null,
    status: "open",
  },
  expected_amount_minor_units: "145000",
  time_review_pending: false,
  refund_review_pending: false,
  participants: [
    { device_id: "dev-1", name: "Barra", finished_at: "2026-12-10T18:00:00Z", status: "active" },
  ],
  movements: [
    {
      direction: "in",
      amount_minor_units: "20000",
      reason: "Base adicional",
      created_at: "2026-12-10T14:00:00Z",
      recorded_at: "2026-12-10T14:00:00Z",
      created_by: "u1",
      device_id: "Barra",
      actor: "Camila",
      permission: "cash.collect",
    },
    {
      direction: "out",
      amount_minor_units: "15000",
      reason: "Hielo",
      created_at: "2026-12-10T15:00:00Z",
      recorded_at: "2026-12-10T15:00:00Z",
      created_by: "u1",
      device_id: "Barra",
      actor: "Camila",
      permission: "cash.collect",
    },
    {
      direction: "out",
      amount_minor_units: "5000",
      reason: "Servilletas",
      created_at: "2026-12-10T16:00:00Z",
      recorded_at: "2026-12-10T16:00:00Z",
      created_by: "u1",
      device_id: "Barra",
      actor: "Mateo",
      permission: "cash.open",
    },
    {
      direction: "in",
      amount_minor_units: "10000",
      reason: "Cambio suelto",
      created_at: "2026-12-10T17:00:00Z",
      recorded_at: "2026-12-10T17:00:00Z",
      created_by: "u1",
      device_id: "Barra",
      actor: "Mateo",
      permission: "cash.collect",
    },
  ],
};

test("summarizeCash calcula ventas netas y detecta estados parciales o celular perdido", () => {
  // expected (145000) - opening (100000) - movedIn (30000) + movedOut (20000) = 35000
  const clean = summarizeCash(baseSummary, 0);
  expect(clean.opening).toBe(100000n);
  expect(clean.expected).toBe(145000n);
  expect(clean.movedIn).toBe(30000n);
  expect(clean.movedOut).toBe(20000n);
  expect(clean.netSales).toBe(35000n);
  expect(clean.partial).toBe(false);
  expect(clean.hasLost).toBe(false);

  const withLost = summarizeCash({
    ...baseSummary,
    participants: [{ device_id: "dev-2", name: "Caja 2", finished_at: null, status: "lost" }],
  });
  expect(withLost.hasLost).toBe(true);
  expect(withLost.unfinished).toBe(false);

  expect(summarizeCash(baseSummary, 1).partial).toBe(true);
});

test("un gasto pagado de la caja no se resta de los cobros", () => {
  const summary = {
    ...baseSummary,
    expected_amount_minor_units: "127000",
    expenses_minor_units: "18000",
  };
  expect(summarizeCash(summary).netSales).toBe(35000n);
  render(<CashOverview summary={summary} business={business} />);
  expect(screen.getByText(/\u2212\$\s*18\.000/)).toBeVisible();
});

test("CashOverview muestra totales y estado según conectividad y revisión", () => {
  const { rerender } = render(<CashOverview summary={baseSummary} business={business} />);
  expect(screen.getByText(/145\.000/)).toBeVisible();
  expect(screen.getByText("Todos sincronizados")).toBeVisible();
  expect(screen.getByText(/\+\$\s*35\.000/)).toBeVisible();

  rerender(<CashOverview summary={baseSummary} business={business} online={false} />);
  expect(screen.getByText("Total parcial · sin conexión")).toBeVisible();

  rerender(
    <CashOverview
      summary={{
        ...baseSummary,
        participants: [{ device_id: "dev-2", name: "Caja 2", finished_at: null, status: "lost" }],
      }}
      business={business}
    />,
  );
  expect(screen.getByText("Cierre con revisión · celular perdido")).toBeVisible();
});

test("CashMovementsList filtra entradas y retiros y alterna el límite visible", () => {
  render(<CashMovementsList movements={baseSummary.movements} business={business} limit={2} />);
  expect(screen.getAllByRole("listitem")).toHaveLength(2);
  fireEvent.click(screen.getByRole("button", { name: "Ver los 4 movimientos" }));
  expect(screen.getAllByRole("listitem")).toHaveLength(4);
  fireEvent.click(screen.getByRole("button", { name: "Ver menos" }));
  expect(screen.getAllByRole("listitem")).toHaveLength(2);

  const filterGroup = screen.getByRole("group", { name: "Filtrar movimientos" });
  fireEvent.click(within(filterGroup).getByRole("button", { name: "Retiros" }));
  const items = screen.getAllByRole("listitem");
  expect(items).toHaveLength(2);
  expect(within(items[0]!).getByText(/Hielo/)).toBeVisible();
  expect(within(items[1]!).getByText(/Servilletas/)).toBeVisible();
});
