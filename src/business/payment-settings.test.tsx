import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import type { Row } from "@/backend/schema";
import type { ReadClient } from "@/sync/read-business";
import { PaymentSettingsCard } from "./payment-settings";
import type { Feedback } from "./business-types";

test("activa medios de pago con su dato de referencia", async () => {
  const rpc = vi.fn(async () => ({ data: null, error: null }));
  const feedback: Feedback = {
    working: false,
    perform: async (task) => {
      await task();
    },
    fail: vi.fn(),
    confirm: vi.fn(),
  };
  const business = {
    id: "biz-1",
    payment_methods: ["tarjeta"],
    nequi_account: "",
    breb_key: "",
  } as unknown as Row<"businesses">;
  render(
    <PaymentSettingsCard
      client={{ rpc } as unknown as ReadClient}
      business={business}
      feedback={feedback}
    />,
  );

  expect(screen.getByRole("checkbox", { name: "Tarjeta" })).toBeChecked();
  fireEvent.click(screen.getByRole("checkbox", { name: "Nequi" }));
  fireEvent.change(screen.getByLabelText("Número de Nequi (opcional)"), {
    target: { value: "300 123 4567" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Guardar cobros" }));

  await waitFor(() =>
    expect(rpc).toHaveBeenCalledWith(
      "apply_operation",
      expect.objectContaining({
        p_business_id: "biz-1",
        p_type: "business.save",
        p_data: {
          payment_methods: ["tarjeta", "nequi"],
          nequi_account: "300 123 4567",
          breb_key: "",
        },
      }),
    ),
  );
});
