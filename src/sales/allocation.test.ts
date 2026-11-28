import { describe, expect, it } from "vitest";
import { allocateTransfer } from "./allocation";

describe("allocateTransfer", () => {
  it("preserves every minor unit when moving a quantity line in parts", () => {
    const first = allocateTransfer("quantity", 3, 1000n, 1);
    expect(first).toEqual({ movedAmount: 333n, remainingAmount: 667n, remainingQuantity: 2 });

    const last = allocateTransfer("quantity", 2, first.remainingAmount, 2);
    expect(last).toEqual({ movedAmount: 667n, remainingAmount: 0n, remainingQuantity: 0 });
  });

  it("moves amount-based items only as a whole line", () => {
    expect(allocateTransfer("amount", null, 101n, null)).toEqual({
      movedAmount: 101n,
      remainingAmount: 0n,
      remainingQuantity: null,
    });
  });
});
