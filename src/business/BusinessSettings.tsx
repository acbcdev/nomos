import { useState } from "react";
import type { FormEvent } from "react";
import { Save } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { inventoryStorage } from "@/inventory/storage";
import { currencyScale } from "./money";
import type {
  BackendClient,
  Business,
  DeviceSyncStatus,
  Feedback,
  PaymentTiming,
  RefundMode,
} from "./business-types";

const currencies = Intl.supportedValuesOf("currency");
const timeZones = Intl.supportedValuesOf("timeZone");
const modules = [
  {
    id: "pedidos",
    label: "Pedidos",
    detail: "Ventas, cobros y recibos internos.",
  },
  { id: "mesas", label: "Mesas", detail: "Requiere Pedidos." },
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

type Rules = Pick<
  Business,
  | "enabled_modules"
  | "cash_entry_mode"
  | "counter_payment_timing"
  | "takeout_payment_timing"
  | "refund_mode"
  | "counter_service_tracking"
  | "takeout_service_tracking"
>;

function rulesOf(business: Business): Rules {
  return {
    enabled_modules: business.enabled_modules,
    cash_entry_mode: business.cash_entry_mode,
    counter_payment_timing: business.counter_payment_timing,
    takeout_payment_timing: business.takeout_payment_timing,
    refund_mode: business.refund_mode,
    counter_service_tracking: business.counter_service_tracking,
    takeout_service_tracking: business.takeout_service_tracking,
  };
}

function readSettingsForm(form: FormData, business: Business) {
  return {
    name: String(form.get("business-name") ?? ""),
    accent: String(form.get("accent") ?? business.accent),
    currency: String(form.get("currency") ?? business.currency),
    locale: String(form.get("locale") ?? business.locale),
    timeZone: String(form.get("time-zone") ?? business.time_zone),
    dayStart: String(form.get("day-start") ?? "00:00"),
    margin: Number(form.get("offline-margin")),
    hardLimit: Number(form.get("offline-hard-limit")),
  };
}

function isSensitiveChange(
  business: Business,
  values: ReturnType<typeof readSettingsForm>,
  rules: Rules,
) {
  return (
    values.currency !== business.currency ||
    values.locale !== business.locale ||
    values.timeZone !== business.time_zone ||
    values.dayStart !== business.operational_day_start.slice(0, 5) ||
    rules.enabled_modules.join("|") !== business.enabled_modules.join("|") ||
    values.margin !== business.offline_margin_hours ||
    values.hardLimit !== business.offline_hard_limit_hours ||
    rules.cash_entry_mode !== business.cash_entry_mode ||
    rules.counter_payment_timing !== business.counter_payment_timing ||
    rules.takeout_payment_timing !== business.takeout_payment_timing ||
    rules.refund_mode !== business.refund_mode ||
    rules.counter_service_tracking !== business.counter_service_tracking ||
    rules.takeout_service_tracking !== business.takeout_service_tracking
  );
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
    <fieldset className="module-fieldset">
      <legend>Módulos del negocio</legend>
      <div className="module-list">
        {modules.map((item) => {
          const locked = item.id === "pedidos" && enabled.includes("mesas");
          return (
            <label className="module-choice" key={item.id}>
              <input
                type="checkbox"
                checked={enabled.includes(item.id)}
                disabled={working || locked}
                onChange={(event) =>
                  onChange(
                    event.target.checked
                      ? [...enabled, item.id]
                      : enabled.filter((id) => id !== item.id),
                  )
                }
              />
              <span>
                <strong>{item.label}</strong>
                <small>{item.detail}</small>
              </span>
              <Badge variant="outline">
                {enabled.includes(item.id) ? "Activo" : "Desactivado"}
              </Badge>
            </label>
          );
        })}
      </div>
      <p className="small-note">
        Habilitar un módulo no concede a nadie permiso para operar. Mesas requiere Pedidos; los
        otros módulos son independientes. La desactivación se bloquea hasta poder comprobar
        pendientes de todos los dispositivos preparados.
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
    <fieldset className="accent-fieldset">
      <legend>Acento de identidad</legend>
      <ToggleGroup
        aria-label="Acento del negocio"
        value={[accent]}
        onValueChange={(values) => {
          if (values[0]) onChange(values[0]);
        }}
      >
        {["menta", "lavanda", "rosa"].map((tone) => (
          <ToggleGroupItem key={tone} value={tone}>
            <span className="accent-dot" data-tone={tone} aria-hidden="true" />
            {tone[0].toUpperCase() + tone.slice(1)}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </fieldset>
  );
}

function IdentityFields({ business }: { business: Business }) {
  const currencyNames = new Intl.DisplayNames([business.locale], { type: "currency" });
  return (
    <>
      <Field>
        <FieldLabel htmlFor="business-name">Nombre</FieldLabel>
        <Input
          id="business-name"
          name="business-name"
          defaultValue={business.name}
          maxLength={120}
          required
        />
      </Field>
      <Field>
        <FieldLabel htmlFor="currency">Moneda de operación</FieldLabel>
        <select
          id="currency"
          name="currency"
          defaultValue={business.currency}
          disabled={!!business.first_amount_at}
        >
          {!currencies.includes(business.currency) && (
            <option value={business.currency}>{business.currency}</option>
          )}
          {currencies.map((currency) => (
            <option key={currency} value={currency}>
              {currency} · {currencyNames.of(currency)}
            </option>
          ))}
        </select>
        <small>
          {business.first_amount_at
            ? "Moneda fijada por la primera operación con importe."
            : `Precisión según moneda: ${currencyScale(business.currency, business.locale)} decimales.`}
        </small>
      </Field>
      <Field>
        <FieldLabel htmlFor="locale">Formato regional</FieldLabel>
        <select id="locale" name="locale" defaultValue={business.locale}>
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
          defaultValue={business.time_zone}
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
          defaultValue={business.operational_day_start.slice(0, 5)}
          required
        />
        <small>La hora agrupa operaciones; no cierra cuentas.</small>
      </Field>
    </>
  );
}

function OperationRules({ rules, onChange }: { rules: Rules; onChange: (rules: Rules) => void }) {
  const change = (patch: Partial<Rules>) => onChange({ ...rules, ...patch });
  return (
    <>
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

function OfflineLimits({ business }: { business: Business }) {
  return (
    <>
      <Field>
        <FieldLabel htmlFor="offline-margin">Margen offline (horas)</FieldLabel>
        <Input
          id="offline-margin"
          name="offline-margin"
          type="number"
          min="0"
          max="48"
          defaultValue={business.offline_margin_hours}
          required
        />
        <small>Extiende la autorización después del fin del turno.</small>
      </Field>
      <Field>
        <FieldLabel htmlFor="offline-hard-limit">Límite offline (horas)</FieldLabel>
        <Input
          id="offline-hard-limit"
          name="offline-hard-limit"
          type="number"
          min="12"
          max="168"
          defaultValue={business.offline_hard_limit_hours}
          required
        />
        <small>Tope máximo desde la preparación. Base acordada: 72 horas.</small>
      </Field>
    </>
  );
}

export function BusinessSettings({
  client,
  business,
  loads,
  pendingDevices,
  feedback,
  onPendingDevices,
  onAccentChange,
}: {
  client: BackendClient;
  business: Business;
  /** Changes every time the business is (re)loaded from the backend. */
  loads: number;
  pendingDevices: DeviceSyncStatus[];
  feedback: Feedback;
  onPendingDevices: (devices: DeviceSyncStatus[]) => void;
  onAccentChange: (accent: string) => void;
}) {
  const [rules, setRules] = useState(() => rulesOf(business));
  const [loaded, setLoaded] = useState(loads);
  if (loaded !== loads) {
    setLoaded(loads);
    setRules(rulesOf(business));
  }

  async function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const modules = rules.enabled_modules;
    if (modules.includes("mesas") && !modules.includes("pedidos")) {
      feedback.fail("Mesas requiere Pedidos. Activa Pedidos antes de guardar.");
      return;
    }
    if (business.enabled_modules.includes("inventario") && !modules.includes("inventario")) {
      const pendingInventory = await inventoryStorage.pending(business.id);
      if (pendingInventory.length) {
        feedback.fail(
          `No se puede desactivar Inventario mientras este celular tiene ${pendingInventory.length} entrada(s) pendiente(s). Sincronízalas primero.`,
        );
        return;
      }
    }
    const values = readSettingsForm(new FormData(event.currentTarget), business);
    const sensitiveChanged = isSensitiveChange(business, values, rules);
    await feedback.perform(async () => {
      feedback.fail("");
      feedback.confirm("");
      if (sensitiveChanged) {
        const status = await client.rpc("list_business_device_sync_status", {
          p_business_id: business.id,
        });
        if (status.error) {
          feedback.fail(status.error.message);
          return;
        }
        const pending = status.data as DeviceSyncStatus[];
        onPendingDevices(pending);
        if (pending.length) {
          feedback.fail(
            `Cambio sensible bloqueado. Sincroniza o declara perdidos estos celulares: ${pending.map((item) => item.name).join(", ")}.`,
          );
          return;
        }
      }
      const { error: saveError } = await client.rpc("update_business_configuration", {
        p_business_id: business.id,
        p_name: values.name,
        p_accent: values.accent,
        p_currency: values.currency,
        p_locale: values.locale,
        p_time_zone: values.timeZone,
        p_day_start: values.dayStart,
        p_enabled_modules: modules,
        p_margin_hours: values.margin,
        p_hard_limit_hours: values.hardLimit,
        p_cash_mode: rules.cash_entry_mode,
        p_counter_timing: rules.counter_payment_timing,
        p_takeout_timing: rules.takeout_payment_timing,
        p_refund_mode: rules.refund_mode,
        p_counter_service_tracking: rules.counter_service_tracking,
        p_takeout_service_tracking: rules.takeout_service_tracking,
      });
      if (saveError) feedback.fail(saveError.message);
      else
        feedback.confirm(
          "Configuración del negocio guardada. Los celulares deben sincronizar antes de operar con las reglas nuevas.",
        );
    });
  }

  return (
    <form
      id="business-settings"
      className="business-card"
      onSubmit={(event) => void saveSettings(event)}
    >
      <input type="hidden" name="accent" value={business.accent} />
      <div className="business-section-title">
        <div>
          <p className="eyebrow">01 / NEGOCIO</p>
          <h2>Identidad y operación</h2>
        </div>
        <div>
          <Button type="submit" disabled={feedback.working}>
            <Save data-icon="inline-start" aria-hidden="true" />
            Guardar cambios
          </Button>
        </div>
      </div>
      {pendingDevices.length > 0 && (
        <Alert role="status">
          <AlertTitle>Celulares sin la configuración vigente</AlertTitle>
          <AlertDescription>
            Los cambios sensibles esperan sincronización.{" "}
            {pendingDevices.map((item) => item.name).join(", ")}. Para excluir un celular perdido,
            decláralo en <a href="#dispositivos">Dispositivos</a>.
          </AlertDescription>
        </Alert>
      )}
      <div className="business-form-grid">
        <IdentityFields business={business} />
        <OperationRules rules={rules} onChange={setRules} />
        <OfflineLimits business={business} />
      </div>
      <ModuleChoices
        enabled={rules.enabled_modules}
        working={feedback.working}
        onChange={(enabled_modules) => setRules({ ...rules, enabled_modules })}
      />
      <AccentChoice accent={business.accent} onChange={onAccentChange} />
    </form>
  );
}
