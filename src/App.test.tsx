import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import App from "./App";

test("identifica Nomos y permite cambiar el acento de la muestra sin registrar operaciones", () => {
  render(<App />);
  expect(screen.getByRole("heading", { name: "Nomos" })).toBeVisible();
  expect(screen.getByText("Gestiona la operación de tu negocio y tu equipo.")).toBeVisible();
  expect(screen.getByText("Esta muestra no registra operaciones.")).toBeVisible();
  const lavender = screen.getByRole("button", { name: "Lavanda" });
  fireEvent.click(lavender);
  expect(lavender).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("button", { name: "Menta" })).toHaveAttribute("aria-pressed", "false");
});

test("valida una etiqueta y anuncia su aplicación solo a la muestra", () => {
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "Aplicar a la muestra" }));
  expect(screen.getByLabelText("Etiqueta de la muestra")).toHaveAttribute("aria-invalid", "true");
  expect(screen.getByText("Escribe una etiqueta para la muestra.")).toBeVisible();
  fireEvent.change(screen.getByLabelText("Etiqueta de la muestra"), {
    target: { value: "Mostrador de ejemplo" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Aplicar a la muestra" }));
  expect(screen.getByText("Etiqueta aplicada a la muestra.")).toBeVisible();
  expect(screen.getByRole("heading", { name: "Mostrador de ejemplo" })).toBeVisible();
});
