import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { PaymentSettingsCard } from "./payment-settings";

test("activa medios de pago con su dato de referencia", async () => {
  const rpc = vi.fn(async (name: string) =>
    name === "get_business_payment_settings"
      ? { data: { methods: ["tarjeta"], nequi: "", breb: "" }, error: null }
      : { data: null, error: null },
  );
  render(<PaymentSettingsCard client={{ rpc } as never} businessId="biz-1" />);

  await waitFor(() => expect(screen.getByRole("checkbox", { name: "Tarjeta" })).toBeChecked());
  fireEvent.click(screen.getByRole("checkbox", { name: "Nequi" }));
  fireEvent.change(screen.getByLabelText("Número de Nequi (opcional)"), {
    target: { value: "300 123 4567" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Guardar cobros" }));

  await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Cobros guardados."));
  expect(rpc).toHaveBeenCalledWith("set_business_payment_settings", {
    p_business_id: "biz-1",
    p_methods: ["tarjeta", "nequi"],
    p_nequi: "300 123 4567",
    p_breb: "",
  });
});
