import type { PaymentTiming } from "./business-types";

export type OrderFlowRules = {
  timing: PaymentTiming;
  tracking: boolean;
};

export const orderFlows = [
  {
    id: "restaurante",
    name: "Restaurante",
    steps: "Pedir → Preparar → Servir → Cobrar",
    timing: "after_service",
    tracking: true,
  },
  {
    id: "cafeteria",
    name: "Cafetería",
    steps: "Pedir → Cobrar → Preparar → Servir",
    timing: "before_service",
    tracking: true,
  },
  {
    id: "rapido",
    name: "Rápido",
    steps: "Pedir → Cobrar, sin marcar preparación ni entrega",
    timing: "after_service",
    tracking: false,
  },
] as const satisfies readonly ({ id: string; name: string; steps: string } & OrderFlowRules)[];

export type OrderFlow = (typeof orderFlows)[number];

export function orderFlowOf(rules: OrderFlowRules): OrderFlow | undefined {
  return orderFlows.find(
    (flow) => flow.timing === rules.timing && flow.tracking === rules.tracking,
  );
}
