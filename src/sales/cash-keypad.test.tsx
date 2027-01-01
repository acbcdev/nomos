import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { CashKeypadDialog } from "./cash-keypad";

test("CashKeypadDialog en modo cobro usa billetes rápidos, teclado táctil y confirma el cambio", async () => {
  const onConfirm = vi.fn<(v: string) => void>();
  const onOpenChange = vi.fn<(open: boolean) => void>();
  render(
    <CashKeypadDialog
      open
      onOpenChange={onOpenChange}
      mode="collect"
      title="Cobrar Mesa 1"
      referenceLabel="Total"
      referenceMinor={48500n}
      currency="COP"
      locale="es-CO"
      initialValue=""
      onConfirm={onConfirm}
    />,
  );

  // Use keypad keys: 4 -> 0 -> 000 = 40000 (insufficient for 48500)
  const keypad = screen.getByRole("group", { name: "Teclado numérico" });
  expect(keypad).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "4" }));
  fireEvent.click(screen.getByRole("button", { name: "0" }));
  fireEvent.click(screen.getByRole("button", { name: "000" }));
  const insufficient = screen.getByRole("button", { name: /Faltan/ });
  expect(insufficient).toBeDisabled();

  // Backspace once -> 400, then clear and use bill suggestion 50.000
  fireEvent.click(screen.getByRole("button", { name: "Borrar" }));
  fireEvent.click(screen.getByRole("button", { name: /\$\s*50\.000/ }));

  const confirmBtn = screen.getByRole("button", { name: /Cobrar · cambio/ });
  expect(confirmBtn).toBeEnabled();
  expect(confirmBtn).toHaveTextContent(/1\.500/);

  fireEvent.click(confirmBtn);
  await waitFor(() => expect(onConfirm).toHaveBeenCalledWith("50000"));
  expect(onOpenChange).toHaveBeenCalledWith(false);
});

test("CashKeypadDialog en modo cierre calcula diferencia y admite Igual al esperado", async () => {
  const onConfirm = vi.fn<(v: string) => void>();
  const onOpenChange = vi.fn<(open: boolean) => void>();
  render(
    <CashKeypadDialog
      open
      onOpenChange={onOpenChange}
      mode="close"
      title="Cerrar caja"
      referenceLabel="Esperado"
      referenceMinor={1250n}
      currency="USD"
      locale="en-US"
      initialValue=""
      submitLabel="Usar este conteo"
      onConfirm={onConfirm}
    />,
  );

  // Decimal keypad for USD (scale 2): 1 -> 0 -> . -> 5 -> 0 => 10.50 -> Faltan $2.00
  fireEvent.click(screen.getByRole("button", { name: "1" }));
  fireEvent.click(screen.getByRole("button", { name: "0" }));
  fireEvent.click(screen.getByRole("button", { name: "." }));
  fireEvent.click(screen.getByRole("button", { name: "5" }));
  fireEvent.click(screen.getByRole("button", { name: "0" }));
  expect(screen.getByText(/Faltan \$2\.00/)).toBeVisible();

  fireEvent.click(screen.getByRole("button", { name: "Igual al esperado" }));
  expect(screen.getByText("Cuadra")).toBeVisible();

  fireEvent.click(screen.getByRole("button", { name: "Usar este conteo" }));
  await waitFor(() => expect(onConfirm).toHaveBeenCalledWith("12.50"));
  expect(onOpenChange).toHaveBeenCalledWith(false);
});
