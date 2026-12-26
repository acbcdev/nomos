// How an order moves, as fixed presets. Each one is a pair of rules production already stores
// (payment timing + service tracking) and freezes on the account when it opens.
// The fourth pair, charging first without tracking, is left out: the backend rejects its products.
export type Rules = { timing: "before_service" | "after_service"; tracking: boolean };
export const flows = [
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
] as const satisfies readonly ({ id: string; name: string; steps: string } & Rules)[];
export type Flow = (typeof flows)[number];

export const flowOf = (rules: Rules): Flow | undefined =>
  flows.find((f) => f.timing === rules.timing && f.tracking === rules.tracking);

// Shared by the Configuración and Mesas prototypes, which are separate pages.
const key = "nomos:prototype:flujo";
export const loadFlow = (): Flow =>
  flows.find((f) => f.id === localStorage.getItem(key)) ?? flows[0];
export const saveFlow = (flow: Flow) => localStorage.setItem(key, flow.id);
