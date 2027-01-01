import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { buildHomeReviewCases } from "./home-review-cases";
import { ReviewHoldBanner, ReviewSheet } from "./home-reviews";

const business = { currency: "COP", locale: "es-CO", time_zone: "America/Bogota" };
const second = { id: "p2", operation_id: "op2", account_id: "a1", amount: 18000, status: "review" };
const copy = {
  accounts: [{ id: "a1", name: "Mesa 3" }],
  payments: [{ id: "p1", operation_id: "op1", account_id: "a1", amount: 18000, status: "valid" }],
  operations: [{ id: "op2", member_id: "m1", recorded_at: "2026-12-10T15:10:00Z" }],
  member_names: [{ id: "m1", name: "Luisa" }],
};
const refund = { id: "r2", operation_id: "op3", payment_id: "p1", amount: 9000, reason: "Frío" };
const cases = buildHomeReviewCases(
  { payments: [second], refunds: [refund] } as never,
  copy as never,
  business,
);

test("cada caso dice la cuenta, quién lo registró y qué operación lo resuelve", () => {
  expect(cases.map(({ kind, title }) => [kind, title])).toEqual([
    ["payment", "Mesa 3"],
    ["refund", "Mesa 3"],
  ]);
  expect(cases[0]!.facts).toContainEqual(["Registró", "Luisa"]);
  expect(cases[0]!.resolve("collected", "Pagó dos veces")).toEqual({
    type: "payment.review",
    data: { payment_id: "p2", outcome: "collected", reason: "Pagó dos veces" },
  });
  expect(cases[1]!.resolve("duplicate", "Repetido")).toEqual({
    type: "refund.review",
    data: { refund_id: "r2", outcome: "duplicate", reason: "Repetido" },
  });
});

test("el aviso de la caja cuenta los casos y abre la revisión", () => {
  const onReview = vi.fn();
  render(<ReviewHoldBanner cases={cases} onReview={onReview} />);
  expect(screen.getByText("2 casos por revisar.")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Revisar" }));
  expect(onReview).toHaveBeenCalledTimes(1);
});

test("resolver exige qué pasó y el motivo", async () => {
  const onSubmit = vi.fn().mockResolvedValue({ ok: true, message: "Listo" });
  render(
    <ReviewSheet
      reviewCase={cases[0]!}
      index={0}
      total={1}
      onClose={vi.fn()}
      onSubmit={onSubmit}
    />,
  );
  expect(screen.getByRole("button", { name: "Resolver" })).toBeDisabled();

  fireEvent.click(screen.getByRole("radio", { name: /Fue un cobro repetido/ }));
  fireEvent.change(screen.getByPlaceholderText("Qué pasó, en una frase"), {
    target: { value: "El cliente solo pagó una vez." },
  });
  fireEvent.click(screen.getByRole("button", { name: "Resolver" }));

  await waitFor(() =>
    expect(onSubmit).toHaveBeenCalledWith("duplicate", "El cliente solo pagó una vez."),
  );
});
