import type { Row } from "@/backend/schema";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { currencyScale } from "./money";

const currencies = Intl.supportedValuesOf("currency");
const timeZones = Intl.supportedValuesOf("timeZone");

export function IdentityFields({
  business,
  currencyLocked,
}: {
  business: Row<"businesses">;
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
