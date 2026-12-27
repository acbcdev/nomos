import { expect, test } from "vitest";
import { orderFlowOf, orderFlows } from "./order-flows";

test("maps supported timing and tracking pairs to their order flow preset", () => {
  expect(orderFlowOf({ timing: "after_service", tracking: true })?.id).toBe("restaurante");
  expect(orderFlowOf({ timing: "before_service", tracking: true })?.id).toBe("cafeteria");
  expect(orderFlowOf({ timing: "after_service", tracking: false })?.id).toBe("rapido");
});

test("returns undefined for the unsupported before_service without tracking pair", () => {
  expect(orderFlowOf({ timing: "before_service", tracking: false })).toBeUndefined();
  expect(orderFlows.map((flow) => flow.id)).toEqual(["restaurante", "cafeteria", "rapido"]);
});
