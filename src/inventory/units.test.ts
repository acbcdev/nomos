import { expect, test } from "vitest";
import { compatibleUnits, convertQuantity } from "./units";

test("converts only explicit compatible measurement families", () => {
  expect(convertQuantity("2", "kg", "g")).toBe("2000");
  expect(convertQuantity("100", "g", "kg")).toBe("0.1");
  expect(convertQuantity("1.5", "l", "ml")).toBe("1500");
  expect(convertQuantity("2", "unit", "unit")).toBe("2");
  expect(convertQuantity("1", "l", "g")).toBeNull();
  expect(convertQuantity("2 packages", "unit", "unit")).toBeNull();
});

test("offers only the units a quantity can be converted from", () => {
  expect(compatibleUnits("kg")).toEqual(["mg", "g", "kg"]);
  expect(compatibleUnits("unit")).toEqual(["unit"]);
});
