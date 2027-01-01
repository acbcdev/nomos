import { expect, test } from "vitest";
import type { BusinessTable, FloorArea } from "./business-types";
import {
  addArea,
  anchor,
  nextTableName,
  paint,
  readFloor,
  renameArea,
  shiftArea,
  type Floor,
} from "./floor-model";

const table = (id: string, area: string | null, col?: number, row?: number): BusinessTable => ({
  id,
  name: `Mesa ${id}`,
  status: "available",
  kind: "cuadrada",
  area,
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
const terraza: FloorArea = { name: "Terraza", cells: [{ col: 3, row: 1 }] };

test("readFloor da forma a un área antigua junto a las guardadas y mueve sus mesas con ella", () => {
  const floor = readFloor([table("a", "Salón", 1, 1), table("b", "Patio", 5, 4)], [salon]);

  expect(floor.areas).toEqual([salon, { name: "Patio", cells: [{ col: 3, row: 1 }] }]);
  expect(floor.tables[1]).toMatchObject({ area: "Patio", grid_col: 3, grid_row: 1 });
});

test("readFloor saca del plano la mesa cuya casilla no es de su área", () => {
  const floor = readFloor([table("a", "Salón", 3, 1)], [salon, terraza]);

  expect(floor.tables[0]).toMatchObject({ area: null, grid_col: null, grid_row: null });
});

test("shiftArea no encima un área sobre otra ni la saca del plano", () => {
  const floor: Floor = { areas: [salon, terraza], tables: [] };

  expect(shiftArea(floor, "Terraza", -1, 0)).toBeNull();
  expect(shiftArea(floor, "Salón", 0, -1)).toBeNull();
  expect(shiftArea(floor, "Terraza", 0, 1)?.areas[1].cells).toEqual([{ col: 3, row: 2 }]);
});

test("paint suelta solo casillas vacías y un área sin casillas desaparece", () => {
  const floor: Floor = { areas: [salon, terraza], tables: [table("a", "Salón", 1, 1)] };

  expect(paint(floor, "Salón", salon.cells, "remove").areas[0].cells).toEqual([{ col: 1, row: 1 }]);
  expect(paint(floor, "Terraza", terraza.cells, "remove").areas).toEqual([salon]);
});

test("paint no amplía un área sobre casillas de otra", () => {
  const floor: Floor = { areas: [salon, terraza], tables: [] };

  const next = paint(
    floor,
    "Salón",
    [
      { col: 3, row: 1 },
      { col: 1, row: 2 },
    ],
    "add",
  );
  expect(next.areas[0].cells).toEqual([...salon.cells, { col: 1, row: 2 }]);
});

test("anchor lleva el plano a la esquina con sus mesas", () => {
  const floor: Floor = { areas: [terraza], tables: [table("a", "Terraza", 3, 1)] };

  expect(anchor(floor)).toEqual({
    areas: [{ name: "Terraza", cells: [{ col: 1, row: 1 }] }],
    tables: [table("a", "Terraza", 1, 1)],
  });
});

test("los nombres de áreas no se repiten aunque cambien mayúsculas", () => {
  const floor: Floor = { areas: [salon, terraza], tables: [] };

  expect(addArea(floor, " salón ")).toBe("Ya existe esa área.");
  expect(renameArea(floor, "Terraza", "SALÓN")).toBe("Ya existe esa área.");
  expect(renameArea(floor, "Salón", "salón")).not.toBeTypeOf("string");
});

test("nextTableName salta los nombres ocupados", () => {
  const tables = [{ ...table("a", null), name: "Mesa 02" }];

  expect(nextTableName(tables)).toBe("Mesa 03");
  expect(nextTableName([...tables, { ...table("b", null), name: "Mesa 03" }])).toBe("Mesa 04");
});
