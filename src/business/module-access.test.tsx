import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { ModuleAccessNotice } from "./module-access";

test("explica el permiso requerido, la persona activa y oculta Cambiar de persona si solo hay una", () => {
  const { rerender } = render(
    <ModuleAccessNotice
      cause={{
        kind: "no-permission",
        moduleName: "Gastos",
        permissionLabel: "Operar Gastos",
        operator: "camila@laurel.co",
        device: "Mostrador",
        canSwitchPerson: false,
      }}
    />,
  );
  expect(screen.getByText(/Operar Gastos/)).toBeVisible();
  expect(screen.getByText(/camila@laurel\.co · Mostrador/)).toBeVisible();
  expect(screen.getByRole("link", { name: "Ir a Inicio" })).toHaveAttribute("href", "/");
  expect(screen.queryByRole("link", { name: "Cambiar de persona" })).not.toBeInTheDocument();

  rerender(
    <ModuleAccessNotice
      cause={{
        kind: "no-permission",
        moduleName: "Notas",
        permissionLabel: "Operar Notas",
        operator: "mateo@laurel.co",
        device: "Barra",
        canSwitchPerson: true,
      }}
    />,
  );
  expect(screen.getByRole("link", { name: "Cambiar de persona" })).toHaveAttribute(
    "href",
    "/configuracion#dispositivos",
  );
  expect(screen.getByRole("link", { name: "Ir a Inicio" })).toBeVisible();
});

test("explica módulo desactivado y celular sin preparar con sus enlaces correspondientes", () => {
  const { rerender } = render(
    <ModuleAccessNotice cause={{ kind: "module-disabled", moduleName: "Gastos" }} />,
  );
  expect(
    screen.getByText(/El módulo Gastos está desactivado\. Su historial se conserva\./),
  ).toBeVisible();
  expect(screen.getByRole("link", { name: "Ir a Inicio" })).toHaveAttribute("href", "/");

  rerender(<ModuleAccessNotice cause={{ kind: "no-device" }} />);
  expect(screen.getByRole("link", { name: "Configuración → Dispositivos" })).toHaveAttribute(
    "href",
    "/configuracion#dispositivos",
  );
});
