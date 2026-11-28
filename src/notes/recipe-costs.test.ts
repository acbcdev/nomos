import { describe, expect, it } from "vitest";
import { estimateIngredientCosts, estimateRecipeTotal } from "./recipe-costs";

describe("recipe cost estimates", () => {
  it("uses the latest compatible purchase and rounds only the ingredient result", () => {
    const costs = estimateIngredientCosts(
      [{ name: "Harina", quantity: "100", unit: "g", inventory_item_id: "flour" }],
      [
        {
          item_id: "flour",
          item_name: "Harina",
          base_unit: "g",
          purchase_amount_minor_units: "3500",
          quantity_base: "2000",
          created_at: "2026-11-25T10:00:00Z",
        },
      ],
      {},
      2,
      ",",
    );
    expect(costs[0]?.costMinor).toEqual({ numerator: 175n, denominator: 1n });
    expect(
      estimateRecipeTotal(
        costs.map((line) => line.costMinor),
        [25n],
      ),
    ).toBe(200n);
  });
  it("keeps estimates incomplete without a known equivalent or a manual price", () => {
    const costs = estimateIngredientCosts(
      [
        { name: "Leche", quantity: "1", unit: "kg", inventory_item_id: "milk" },
        { name: "Azúcar", quantity: "50", unit: "g", inventory_item_id: null },
      ],
      [
        {
          item_id: "milk",
          item_name: "Leche",
          base_unit: "l",
          purchase_amount_minor_units: "500",
          quantity_base: "1000",
          created_at: "2026-11-25T10:00:00Z",
        },
      ],
      {},
      2,
      ",",
    );
    expect(costs.map((line) => line.costMinor)).toEqual([null, null]);
    expect(
      estimateRecipeTotal(
        costs.map((line) => line.costMinor),
        [],
      ),
    ).toBeNull();
  });
  it("accepts a manual per-unit estimate and rounds after adding extras", () => {
    const costs = estimateIngredientCosts(
      [{ name: "Café", quantity: "2", unit: "unit", inventory_item_id: null }],
      [],
      { 0: "1.25" },
      2,
      ".",
    );
    expect(
      estimateRecipeTotal(
        costs.map((line) => line.costMinor),
        [50n],
      ),
    ).toBe(300n);
  });
  it("allows manual override of a linked purchase and preserves large integer precision", () => {
    const costs = estimateIngredientCosts(
      [{ name: "Café", quantity: "1", unit: "g", inventory_item_id: "coffee" }],
      [
        {
          item_id: "coffee",
          item_name: "Café",
          base_unit: "g",
          purchase_amount_minor_units: "900719925474099312345678",
          quantity_base: "9007199254740993",
          created_at: "2026-11-25T10:00:00Z",
        },
      ],
      { 0: "9007199254740993" },
      0,
      ".",
    );
    expect(costs[0]?.source).toBe("Precio manual por g");
    expect(
      estimateRecipeTotal(
        costs.map((line) => line.costMinor),
        [],
      ),
    ).toBe(9007199254740993n);
    const fromPurchase = estimateIngredientCosts(
      [{ name: "Café", quantity: "1", unit: "g", inventory_item_id: "coffee" }],
      [
        {
          item_id: "coffee",
          item_name: "Café",
          base_unit: "g",
          purchase_amount_minor_units: "900719925474099312345678",
          quantity_base: "9007199254740993",
          created_at: "2026-11-25T10:00:00Z",
        },
      ],
      {},
      0,
      ".",
    );
    expect(fromPurchase[0]?.costMinor).toEqual({
      numerator: 300239975158033104115226n,
      denominator: 3002399751580331n,
    });
  });
  it("keeps sub-micro base-unit conversions until final currency rounding", () => {
    const costs = estimateIngredientCosts(
      [{ name: "Harina", quantity: "0.000001", unit: "mg", inventory_item_id: "flour" }],
      [
        {
          item_id: "flour",
          item_name: "Harina",
          base_unit: "kg",
          purchase_amount_minor_units: "100000000",
          quantity_base: "1.000000",
          created_at: "2026-11-25T10:00:00Z",
        },
      ],
      {},
      0,
      ".",
    );
    expect(costs[0]?.costMinor).toEqual({ numerator: 1n, denominator: 10000n });
    expect(
      estimateRecipeTotal(
        costs.map((line) => line.costMinor),
        [],
      ),
    ).toBe(0n);
  });
});
