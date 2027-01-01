import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { buildHomeReviewCases } from "./home-review-cases";
import { ReviewHoldBanner, ReviewSheet } from "./home-reviews";

const business = { currency: "COP", locale: "es-CO", time_zone: "America/Bogota" };

test("buildHomeReviewCases prioriza los casos que bloquean el cierre y arma hechos claros", () => {
  const cases = buildHomeReviewCases(
    {
      payments: [
        {
          operation_id: "pay-op-1",
          account_id: "acc-1",
          account_name: "Mesa 3",
          table_id: null,
          payment_id: "pay-1",
          account_total_minor_units: "18000",
          received_minor_units: "20000",
          device_id: "dev-1",
          actor: "luisa@cafelaurel.co",
          created_at: "2026-12-10T15:10:00Z",
          status: "pending",
          outcome: null,
          reason: null,
        },
      ],
      times: [
        {
          source: "cash_movement",
          operation_id: "time-op-1",
          recorded_at: "2026-12-10T14:00:00Z",
          received_at: "2026-12-10T15:00:00Z",
          operational_day: "2026-12-10",
          device_id: "dev-1",
          actor: "andres@cafelaurel.co",
        },
      ],
    },
    business,
  );

  expect(cases).toHaveLength(2);
  expect(cases[0]?.kind).toBe("time");
  expect(cases[0]?.blocks).toBe(true);
  expect(cases[1]?.kind).toBe("payment");
  expect(cases[1]?.blocks).toBe(false);
});

test("ReviewHoldBanner resume bloqueos y abre la revisión al pulsar Revisar", () => {
  const onReview = vi.fn();
  const cases = buildHomeReviewCases(
    {
      times: [
        {
          source: "payment",
          operation_id: "t1",
          recorded_at: "2026-12-10T14:00:00Z",
          received_at: "2026-12-10T15:00:00Z",
          operational_day: "2026-12-10",
          device_id: "dev-1",
          actor: "andres@cafelaurel.co",
        },
      ],
      payments: [
        {
          operation_id: "p1",
          account_id: "a1",
          account_name: "Mesa 2",
          table_id: null,
          payment_id: "pm1",
          account_total_minor_units: "15000",
          received_minor_units: "15000",
          device_id: "dev-1",
          actor: "luisa@cafelaurel.co",
          created_at: "2026-12-10T15:10:00Z",
          status: "pending",
          outcome: null,
          reason: null,
        },
      ],
    },
    business,
  );

  render(<ReviewHoldBanner cases={cases} onReview={onReview} />);
  expect(screen.getByText("El cierre espera 1 revisión de 2.")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Revisar" }));
  expect(onReview).toHaveBeenCalledTimes(1);
});

test("ReviewSheet exige opción y motivo, respeta permisos por opción y envía la decisión", async () => {
  const cases = buildHomeReviewCases(
    {
      payments: [
        {
          operation_id: "p1",
          account_id: "a1",
          account_name: "Mesa 4",
          table_id: null,
          payment_id: "pm1",
          account_total_minor_units: "25000",
          received_minor_units: "25000",
          device_id: "dev-1",
          actor: "luisa@cafelaurel.co",
          created_at: "2026-12-10T15:10:00Z",
          status: "pending",
          outcome: null,
          reason: null,
        },
      ],
    },
    business,
  );
  const onSubmit = vi.fn().mockResolvedValue({ ok: true, message: "Listo" });
  render(
    <ReviewSheet
      reviewCase={cases[0]!}
      index={0}
      total={1}
      permissions={{ "operations.review": true, "cash.collect": false }}
      online
      onClose={vi.fn()}
      onSubmit={onSubmit}
    />,
  );

  expect(screen.getByText("¿Se cobró una vez o dos?")).toBeVisible();
  expect(screen.getByRole("radio", { name: /Se recibió dos veces/ })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Resolver" })).toBeDisabled();

  fireEvent.click(screen.getByRole("radio", { name: /Fue un reintento duplicado/ }));
  fireEvent.change(screen.getByPlaceholderText("Qué pasó, en una frase"), {
    target: { value: "El cliente solo pagó una vez." },
  });

  const submit = screen.getByRole("button", { name: "Resolver" });
  expect(submit).toBeEnabled();
  fireEvent.click(submit);

  await waitFor(() =>
    expect(onSubmit).toHaveBeenCalledWith("duplicate", {}, "El cliente solo pagó una vez."),
  );
});
