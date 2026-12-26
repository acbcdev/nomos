import { describe, expect, it } from "vitest";
import { allocateTransfer, splitService } from "./allocation";

describe("splitService", () => {
  it("never leaves a side with more served units than its quantity", () => {
    for (let quantity = 2; quantity <= 8; quantity++)
      for (let delivered = 0; delivered <= quantity; delivered++)
        for (let ready = 0; ready <= quantity - delivered; ready++)
          for (let moved = 1; moved < quantity; moved++) {
            const split = splitService(quantity, ready, delivered, moved);
            for (const [side, units] of [
              [split.moved, moved],
              [split.remaining, quantity - moved],
            ] as const) {
              expect(Math.min(side.ready, side.delivered)).toBeGreaterThanOrEqual(0);
              expect(side.ready + side.delivered).toBeLessThanOrEqual(units);
            }
          }
  });
});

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
