import { Card, CardEyebrow, CardHeader } from "@/components/ui/card";
import { useState } from "react";
import type { FormEvent } from "react";
import { Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { Row } from "@/backend/schema";
import type { ReadClient } from "@/sync/read-business";
import { applyNow } from "@/sync/outbox";
import { currencyScale } from "./money";
import { orderFlowOf, orderFlows } from "./order-flows";
import { State } from "./page";
import { palettes } from "./palettes";
import type { CashEntryMode, Feedback, PaymentTiming, RefundMode } from "./business-types";

type Business = Row<"businesses">;

const currencies = Intl.supportedValuesOf("currency");
const timeZones = Intl.supportedValuesOf("timeZone");
const modules = [
  {
    id: "pedidos",
    label: "Pedidos",
    detail: "Ventas, cobros y recibos internos.",
  },
  { id: "mesas", label: "Mesas", detail: "Requiere Pedidos." },
  { id: "encargos", label: "Encargos", detail: "Entregas para otro día. Requiere Pedidos." },
  {
    id: "inventario",
    label: "Inventario",
    detail: "Independiente de Pedidos.",
  },
  { id: "gastos", label: "Gastos", detail: "Registro de gastos del negocio." },
  {
    id: "notas",
    label: "Notas",
    detail: "Apuntes sencillos y recetas escritas.",
  },
] as const;

type Rules = {
  modules: string[];
  cash_entry_mode: CashEntryMode;
  counter_payment_timing: PaymentTiming;
  takeout_payment_timing: PaymentTiming;
  refund_mode: RefundMode;
  counter_service_tracking: boolean;
  takeout_service_tracking: boolean;
};

function rulesOf(business: Business): Rules {
  return {
    modules: business.modules!,
    cash_entry_mode: business.cash_entry_mode as CashEntryMode,
    counter_payment_timing: business.counter_payment_timing as PaymentTiming,
    takeout_payment_timing: business.takeout_payment_timing as PaymentTiming,
    refund_mode: business.refund_mode as RefundMode,
    counter_service_tracking: business.counter_service_tracking!,
    takeout_service_tracking: business.takeout_service_tracking!,
  };
}

function readSettingsForm(form: FormData) {
  const text = (key: string) => String(form.get(key) ?? "");
  return {
    name: text("business-name"),
    accent: text("accent"),
    locale: text("locale"),
    time_zone: text("time-zone"),
    day_start: text("day-start") || "00:00",
    // A fixed currency is disabled, so the form does not send it.
    ...(form.get("currency") ? { currency: text("currency") } : {}),
  };
}

function ModuleChoices({
  enabled,
  working,
  onChange,
}: {
  enabled: string[];
  working: boolean;
  onChange: (modules: string[]) => void;
}) {
  return (
    <fieldset className="m-0 mt-7 min-w-0 border-0 p-0 [&_legend]:mb-3 [&_legend]:p-0 [&_legend]:text-base [&_legend]:font-bold">
      <legend>Módulos del negocio</legend>
      <div className="divide-y divide-border border-y border-border">
        {modules.map((item) => {
          const active = enabled.includes(item.id);
          const locked = item.id === "pedidos" && enabled.includes("mesas");
          return (
            <label
              className="flex min-h-14 cursor-pointer items-center gap-3 py-3 transition-colors hover:bg-muted/40"
              key={item.id}
            >
              <input
                type="checkbox"
                className="size-4.5 shrink-0 accent-(--accent-ink)"
                checked={active}
                disabled={working || locked}
                onChange={(event) =>
                  onChange(
                    event.target.checked
                      ? [...enabled, item.id]
                      : enabled.filter((id) => id !== item.id),
                  )
                }
              />
              <span className="min-w-0 flex-1">
                <strong className="block text-[0.9375rem] font-semibold">{item.label}</strong>
                <small className="block text-[0.8125rem] text-muted-foreground">
                  {item.detail}
                </small>
              </span>
              <State tone={active ? "ok" : "none"}>{active ? "Activo" : "Desactivado"}</State>
            </label>
          );
        })}
      </div>
      <p className="mt-3 text-[0.8125rem] text-muted-foreground">
        Habilitar un módulo no concede a nadie permiso para operar. Mesas requiere Pedidos; los
        otros módulos son independientes. Pedidos y Mesas no se desactivan con cuentas o encargos
        abiertos.
      </p>
    </fieldset>
  );
}

function AccentChoice({
  accent,
  onChange,
}: {
  accent: string;
  onChange: (accent: string) => void;
}) {
  return (
    <fieldset className="m-0 mt-7 min-w-0 border-0 p-0 [&_legend]:mb-3 [&_legend]:p-0 [&_legend]:text-base [&_legend]:font-bold">
      <legend>Apariencia</legend>
      <p className="mb-3 text-[0.8125rem] text-muted-foreground">
        La paleta define el papel, la barra lateral y el acento del negocio. Claro u oscuro sigue al
        dispositivo.
      </p>
      <div
        role="group"
        aria-label="Paleta del negocio"
        className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4"
      >
        {palettes.map(([id, name]) => {
          const selected = accent === id;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(id)}
              className={`group flex flex-col gap-2 rounded-lg border p-2 text-left transition-colors ${
                selected
                  ? "border-(--accent-ink) bg-primary/45 ring-1 ring-(--accent-ink)"
                  : "border-border bg-card hover:bg-muted/50"
              }`}
            >
              <span
                data-palette={id}
                aria-hidden="true"
                className="grid h-12 w-full grid-cols-[1.5rem_minmax(0,1fr)] overflow-hidden rounded-[6px] border border-border bg-background"
              >
                <span data-sidebar className="flex flex-col gap-1 border-r border-border p-1.5">
                  <span className="h-1 w-2.5 rounded-full bg-foreground/75" />
                  <span className="h-1 w-3 rounded-full bg-(--nav-mark)" />
                  <span className="h-1 w-2 rounded-full bg-muted-foreground/45" />
                </span>
                <span className="flex flex-col justify-between p-1.5">
                  <span className="h-1.5 w-8 rounded-full bg-foreground/80" />
                  <span className="flex items-center gap-1">
                    <span className="h-3 flex-1 rounded-[3px] border border-border bg-card" />
                    <span className="size-2.5 shrink-0 rounded-full bg-seed" />
                  </span>
                </span>
              </span>
              <span className="flex items-center justify-between gap-1.5 px-0.5 text-[0.8125rem] font-medium">
                <span>{name}</span>
                {selected && (
                  <span
                    className="size-1.5 shrink-0 rounded-full bg-(--accent-ink)"
                    aria-hidden="true"
                  />
                )}
              </span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

function IdentityFields({
  business,
  currencyLocked,
}: {
  business: Business;
  currencyLocked: boolean;
}) {
  const currencyNames = new Intl.DisplayNames([business.locale!], { type: "currency" });
  return (
    <>
      <Field>
        <FieldLabel htmlFor="business-name">Nombre</FieldLabel>
        <Input
          id="business-name"
          name="business-name"
          defaultValue={business.name!}
          maxLength={120}
          required
        />
      </Field>
      <Field>
        <FieldLabel htmlFor="currency">Moneda de operación</FieldLabel>
        <select
          id="currency"
          name="currency"
          defaultValue={business.currency!}
          disabled={currencyLocked}
        >
          {!currencies.includes(business.currency!) && (
            <option value={business.currency!}>{business.currency}</option>
          )}
          {currencies.map((currency) => (
            <option key={currency} value={currency}>
              {currency} · {currencyNames.of(currency)}
            </option>
          ))}
        </select>
        <small>
          {currencyLocked
            ? "Moneda fijada por el primer cobro."
            : `Precisión según moneda: ${currencyScale(business.currency!, business.locale!)} decimales.`}
        </small>
      </Field>
      <Field>
        <FieldLabel htmlFor="locale">Formato regional</FieldLabel>
        <select id="locale" name="locale" defaultValue={business.locale!}>
          <option value="es-CO">Español · Colombia</option>
          <option value="es-MX">Español · México</option>
          <option value="es-ES">Español · España</option>
          <option value="en-US">English · United States</option>
        </select>
      </Field>
      <Field>
        <FieldLabel htmlFor="time-zone">Zona horaria del negocio</FieldLabel>
        <Input
          id="time-zone"
          name="time-zone"
          defaultValue={business.time_zone!}
          list="business-timezones"
          required
        />
        <datalist id="business-timezones">
          {timeZones.map((zone) => (
            <option key={zone} value={zone} />
          ))}
        </datalist>
      </Field>
      <Field>
        <FieldLabel htmlFor="day-start">Inicio del día operativo</FieldLabel>
        <Input
          id="day-start"
          name="day-start"
          type="time"
          defaultValue={business.day_start!.slice(0, 5)}
          required
        />
        <small>La hora agrupa operaciones; no cierra cuentas.</small>
      </Field>
    </>
  );
}

function OperationRules({ rules, onChange }: { rules: Rules; onChange: (rules: Rules) => void }) {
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

export function BusinessSettings({
  client,
  business,
  currencyLocked,
  feedback,
  onAccentChange,
}: {
  client: ReadClient;
  business: Business;
  currencyLocked: boolean;
  feedback: Feedback;
  onAccentChange: (accent: string) => void;
}) {
  const [rules, setRules] = useState(() => rulesOf(business));

  async function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { modules } = rules;
    if (modules.includes("mesas") && !modules.includes("pedidos")) {
      feedback.fail("Mesas requiere Pedidos. Activa Pedidos antes de guardar.");
      return;
    }
    if (modules.includes("encargos") && !modules.includes("pedidos")) {
      feedback.fail("Encargos requiere Pedidos. Activa Pedidos antes de guardar.");
      return;
    }
    const values = readSettingsForm(new FormData(event.currentTarget));
    await feedback.perform(async () => {
      feedback.fail("");
      feedback.confirm("");
      const failure = await applyNow(client, business.id!, "business.save", {
        ...values,
        ...rules,
      });
      if (failure) feedback.fail(failure);
      else feedback.confirm("Configuración del negocio guardada.");
    });
  }

  return (
    <Card id="business-settings" as="form" onSubmit={(event) => void saveSettings(event)}>
      <input type="hidden" name="accent" value={business.accent!} />
      <CardHeader>
        <div>
          <CardEyebrow>01 / NEGOCIO</CardEyebrow>
          <h2>Identidad y operación</h2>
        </div>
        <div>
          <Button type="submit" disabled={feedback.working}>
            <Save data-icon="inline-start" aria-hidden="true" />
            Guardar cambios
          </Button>
        </div>
      </CardHeader>
      <div className="space-y-7">
        <div>
          <p className="mb-3 text-[0.75rem] font-semibold tracking-[0.06em] text-muted-foreground uppercase">
            Identidad
          </p>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,250px),1fr))] gap-[18px]">
            <IdentityFields business={business} currencyLocked={currencyLocked} />
          </div>
        </div>
        <div className="border-t border-border pt-6">
          <p className="mb-3 text-[0.75rem] font-semibold tracking-[0.06em] text-muted-foreground uppercase">
            Cobros y operación
          </p>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,250px),1fr))] gap-[18px]">
            <OperationRules rules={rules} onChange={setRules} />
          </div>
        </div>
      </div>
      <div className="mt-7 border-t border-border pt-6">
        <ModuleChoices
          enabled={rules.modules}
          working={feedback.working}
          onChange={(modules) => setRules({ ...rules, modules })}
        />
      </div>
      <div className="mt-7 border-t border-border pt-6">
        <AccentChoice accent={business.accent!} onChange={onAccentChange} />
      </div>
    </Card>
  );
}
