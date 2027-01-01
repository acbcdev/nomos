import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { expect, test, vi } from "vitest";
import { BusinessTables } from "./business-tables";
import type { BusinessTable, Feedback, FloorArea } from "./business-types";
import type { ReadClient } from "@/sync/read-business";

const table = (id: string, name: string, col?: number, row?: number): BusinessTable => ({
  id,
  name,
  status: "available",
  kind: "cuadrada",
  area: col ? "Salón" : null,
  grid_col: col ?? null,
  grid_row: row ?? null,
});

const salon: FloorArea = {
  name: "Salón",
  cells: [
    { col: 1, row: 1 },
    { col: 2, row: 1 },
  ],
};

function renderFloor({
  tables = [table("t-1", "Mesa 1", 1, 1)],
  initialAreas = [salon],
  isOnline = true,
  rejection = null as string | null,
} = {}) {
  const rpc = vi.fn(async () => ({
    data: null,
    error: rejection ? { message: rejection } : null,
  }));
  const feedback: Feedback = {
    working: false,
    perform: async (task) => {
      await task();
    },
    fail: vi.fn(),
    confirm: vi.fn(),
  };
  function Harness() {
    const [list, setList] = useState(tables);
    const [areas, setAreas] = useState(initialAreas);
    return (
      <BusinessTables
        client={{ rpc } as unknown as ReadClient}
        businessId="biz-1"
        tables={list}
        areas={areas}
        isOnline={isOnline}
        feedback={feedback}
        onTablesChange={setList}
        onAreasChange={setAreas}
      />
    );
  }
  render(<Harness />);
  const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
  const saved = () =>
    (
      rpc.mock.lastCall as unknown as [
        string,
        { p_data: { tables: unknown[]; areas: unknown[]; removed: string[] } },
      ]
    )[1].p_data;
  return { rpc, click, saved };
}

const at = (id: string, area: string | null, col: number | null, row: number | null) =>
  expect.objectContaining({ id, area, col, row });

test("coloca una mesa sin ubicar y deshace el cambio", async () => {
  const { click, saved, rpc } = renderFloor({
    tables: [table("t-1", "Mesa 1", 1, 1), table("t-2", "Mesa 2")],
  });

  click("Mesa 2");
  click("Casilla 2-1 de Salón");
  await waitFor(() => expect(saved().tables).toContainEqual(at("t-2", "Salón", 2, 1)));
  expect(rpc).toHaveBeenLastCalledWith(
    "apply_operation",
    expect.objectContaining({ p_type: "floor.save" }),
  );

  click("Deshacer");
  await waitFor(() => expect(saved().tables).toContainEqual(at("t-2", null, null, null)));
});

test("amplía un área, agrega una mesa en ella y le cambia el tipo", async () => {
  const { click, saved } = renderFloor();

  click("Salón");
  click("Casilla libre 1-2");
  await waitFor(() =>
    expect(saved().areas).toEqual([{ name: "Salón", cells: [...salon.cells, { col: 1, row: 2 }] }]),
  );

  click("Casilla 1-2 de Salón");
  await waitFor(() =>
    expect(saved().tables).toContainEqual(
      expect.objectContaining({ name: "Mesa 02", area: "Salón", col: 1, row: 2 }),
    ),
  );

  fireEvent.click(await screen.findByRole("radio", { name: "Sofá, 4 sillas" }));
  await waitFor(() =>
    expect(saved().tables).toContainEqual(
      expect.objectContaining({ name: "Mesa 02", shape: "sofa" }),
    ),
  );
});

test("Recortar suelta una casilla vacía", async () => {
  const { click, saved } = renderFloor();

  click("Salón");
  fireEvent.keyDown(document.body, { key: "x" });
  expect(screen.getByRole("radio", { name: "Recortar" })).toBeChecked();
  click("Casilla 2-1 de Salón");

  await waitFor(() =>
    expect(saved().areas).toEqual([{ name: "Salón", cells: [{ col: 1, row: 1 }] }]),
  );
});

test("quita una mesa del plano sin borrar su historial", async () => {
  const { click, saved } = renderFloor();

  click("Mesa 1, Cuadrada");
  click("Quitar mesa");

  await waitFor(() => expect(saved().removed).toEqual(["t-1"]));
  expect(screen.queryByRole("button", { name: "Mesa 1, Cuadrada" })).not.toBeInTheDocument();
});

test("un cambio rechazado se explica junto al plano y el plano vuelve atrás", async () => {
  const { click } = renderFloor({ rejection: "La mesa tiene cuentas abiertas" });

  click("Mesa 1, Cuadrada");
  click("Quitar mesa");

  expect(await screen.findByRole("alert")).toHaveTextContent("La mesa tiene cuentas abiertas");
  expect(screen.getByRole("button", { name: "Mesa 1, Cuadrada" })).toBeInTheDocument();
});

test("arrastrar un área mueve también sus mesas", async () => {
  const terraza: FloorArea = { name: "Terraza", cells: [{ col: 3, row: 1 }] };
  const { saved, click } = renderFloor({
    tables: [{ ...table("t-2", "Mesa 2", 3, 1), area: "Terraza" }],
    initialAreas: [salon, terraza],
  });
  click("Terraza");
  const spare = screen.getByRole("button", { name: "Casilla libre 3-2" });
  document.elementFromPoint = () => spare;

  fireEvent.pointerDown(screen.getByRole("button", { name: "Terraza" }));
  fireEvent.pointerMove(window);
  fireEvent.pointerUp(window);

  await waitFor(() => expect(saved().tables).toContainEqual(at("t-2", "Terraza", 3, 2)));
  expect(saved().areas).toEqual([salon, { name: "Terraza", cells: [{ col: 3, row: 2 }] }]);
});

test("sin conexión solo se puede consultar", () => {
  renderFloor({ isOnline: false });

  expect(screen.getByText(/cambiarlo necesita conexión/)).toBeVisible();
  expect(screen.getByRole("button", { name: "+ Área" })).toBeDisabled();
});
