import { expect, test } from "vitest";
import {
  currencyScale,
  formatMinorUnits,
  parseMinorUnits,
  roundCalculatedMinorUnits,
} from "./money";

test("convierte entradas sin pasar por coma flotante y rechaza precisión extra", () => {
  expect(parseMinorUnits("10,00", 2)).toBe(1000n);
  expect(parseMinorUnits("10,005", 2)).toBeNull();
  expect(parseMinorUnits("2000", 0)).toBe(2000n);
  expect(parseMinorUnits("-0,01", 2)).toBe(-1n);
  expect(parseMinorUnits("-1,25", 2)).toBe(-125n);
});

test("usa la escala de moneda y redondea cálculos de mitad alejándose de cero", () => {
  expect(currencyScale("COP", "es-CO")).toBe(0);
  expect(currencyScale("USD", "es-CO")).toBe(2);
  expect(roundCalculatedMinorUnits(2001n, 2n)).toBe(1001n);
  expect(roundCalculatedMinorUnits(-2001n, 2n)).toBe(-1001n);
});

test("formatea importes grandes sin perder unidades menores", () => {
  expect(formatMinorUnits(900719925474099312n, "USD", "en-US")).toBe("$9,007,199,254,740,993.12");
  expect(formatMinorUnits(-1n, "USD", "en-US")).toBe("-$0.01");
});
