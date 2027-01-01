import { Field, FieldLabel } from "@/components/ui/field";
import type { CashEntryMode, PaymentTiming, RefundMode } from "./business-types";
import { orderFlowOf, orderFlows } from "./order-flows";

export type Rules = {
  modules: string[];
  cash_entry_mode: CashEntryMode;
  counter_payment_timing: PaymentTiming;
  takeout_payment_timing: PaymentTiming;
  refund_mode: RefundMode;
  counter_service_tracking: boolean;
  takeout_service_tracking: boolean;
};

export function OperationRules({
  rules,
  onChange,
}: {
  rules: Rules;
  onChange: (rules: Rules) => void;
}) {
  const change = (patch: Partial<Rules>) => onChange({ ...rules, ...patch });
  const activeFlow =
    rules.counter_payment_timing === rules.takeout_payment_timing &&
    rules.counter_service_tracking === rules.takeout_service_tracking
      ? orderFlowOf({
          timing: rules.counter_payment_timing,
          tracking: rules.counter_service_tracking,
        })
      : undefined;
  return (
    <>
      <fieldset className="col-span-full grid gap-2">
        <legend className="text-[0.8125rem] font-medium text-muted-foreground">
          Flujo de pedidos
        </legend>
        <div role="group" aria-label="Flujo de pedidos" className="grid gap-2 sm:grid-cols-3">
          {orderFlows.map((flow) => {
            const selected = activeFlow?.id === flow.id;
            return (
              <button
                key={flow.id}
                type="button"
                aria-pressed={selected}
                onClick={() =>
                  change({
                    counter_payment_timing: flow.timing,
                    takeout_payment_timing: flow.timing,
                    counter_service_tracking: flow.tracking,
                    takeout_service_tracking: flow.tracking,
                  })
                }
                className={`flex flex-col gap-1 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                  selected
                    ? "border-(--accent-ink) bg-primary/45 ring-1 ring-(--accent-ink)"
                    : "border-border bg-card hover:bg-muted/50"
                }`}
              >
                <span className="text-[0.875rem] font-semibold">{flow.name}</span>
                <span className="text-[0.75rem] text-muted-foreground">{flow.steps}</span>
              </button>
            );
          })}
        </div>
      </fieldset>
      <Field>
        <FieldLabel htmlFor="cash-entry-mode">Forma de registrar el efectivo</FieldLabel>
        <select
          id="cash-entry-mode"
          value={rules.cash_entry_mode}
          onChange={(event) =>
            change({ cash_entry_mode: event.target.value as "exact" | "received" })
          }
        >
          <option value="exact">Cobro rápido con efectivo exacto</option>
          <option value="received">Capturar efectivo recibido y calcular cambio</option>
        </select>
      </Field>
      <Field>
        <FieldLabel htmlFor="counter-payment-timing">Cobro en mostrador</FieldLabel>
        <select
          id="counter-payment-timing"
          value={rules.counter_payment_timing}
          onChange={(event) =>
            change({ counter_payment_timing: event.target.value as PaymentTiming })
          }
        >
          <option value="before_service">Cobrar antes de entregar</option>
          <option value="after_service">Cobrar después de entregar</option>
        </select>
      </Field>
      <Field>
        <FieldLabel htmlFor="takeout-payment-timing">Cobro para llevar</FieldLabel>
        <select
          id="takeout-payment-timing"
          value={rules.takeout_payment_timing}
          onChange={(event) =>
            change({ takeout_payment_timing: event.target.value as PaymentTiming })
          }
        >
          <option value="before_service">Cobrar antes de entregar</option>
          <option value="after_service">Cobrar después de entregar</option>
        </select>
      </Field>
      <Field>
        <FieldLabel htmlFor="refund-mode">Reembolsos</FieldLabel>
        <select
          id="refund-mode"
          value={rules.refund_mode}
          onChange={(event) => change({ refund_mode: event.target.value as RefundMode })}
        >
          <option value="disabled">Deshabilitados</option>
          <option value="total_only">Devolución total</option>
          <option value="total_and_items">Total, productos y cantidades</option>
        </select>
      </Field>
      <Field>
        <FieldLabel htmlFor="counter-service-tracking">Seguimiento en mostrador</FieldLabel>
        <select
          id="counter-service-tracking"
          value={String(rules.counter_service_tracking)}
          onChange={(event) => change({ counter_service_tracking: event.target.value === "true" })}
        >
          <option value="true">Preparación y entrega por cantidad</option>
          <option value="false">Registrar como ya entregado, sin cola</option>
        </select>
      </Field>
      <Field>
        <FieldLabel htmlFor="takeout-service-tracking">Seguimiento para llevar</FieldLabel>
        <select
          id="takeout-service-tracking"
          value={String(rules.takeout_service_tracking)}
          onChange={(event) => change({ takeout_service_tracking: event.target.value === "true" })}
        >
          <option value="true">Preparación y entrega por cantidad</option>
          <option value="false">Registrar como ya entregado, sin cola</option>
        </select>
      </Field>
    </>
  );
}
