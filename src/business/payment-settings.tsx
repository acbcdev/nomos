import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardEyebrow, CardHeader } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { otherMethods, readPaymentSettings, type PaymentSettings } from "@/sales/payment-methods";
import type { BackendClient } from "./business-types";

/** Which methods besides cash the business accepts, and where that money should arrive. */
export function PaymentSettingsCard({
  client,
  businessId,
}: {
  client: BackendClient;
  businessId: string;
}) {
  const [settings, setSettings] = useState<PaymentSettings>();
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    void readPaymentSettings(client, businessId).then((loaded) => {
      if (alive) setSettings(loaded);
    });
    return () => {
      alive = false;
    };
  }, [client, businessId]);

  if (!settings) return null;

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    setError("");
    const result = await client.rpc("set_business_payment_settings", {
      p_business_id: businessId,
      p_methods: settings!.methods,
      p_nequi: settings!.nequi,
      p_breb: settings!.breb,
    });
    setSaving(false);
    if (result.error) setError(result.error.message);
    else setMessage("Cobros guardados.");
  }

  const reference = (key: "nequi" | "breb", label: string) =>
    settings.methods.includes(key) && (
      <Field>
        <FieldLabel htmlFor={`payment-${key}`}>{label}</FieldLabel>
        <Input
          id={`payment-${key}`}
          maxLength={60}
          value={settings[key]}
          onChange={(event) => setSettings({ ...settings, [key]: event.target.value })}
        />
      </Field>
    );

  return (
    <Card id="business-payments" as="form" onSubmit={(event) => void save(event)}>
      <CardHeader>
        <div>
          <CardEyebrow>COBROS</CardEyebrow>
          <h2>Medios de pago</h2>
        </div>
        <Button type="submit" disabled={saving}>
          Guardar cobros
        </Button>
      </CardHeader>
      <p>
        El efectivo siempre está activo. Los demás medios se confirman a mano y no entran a la caja.
      </p>
      <div className="mt-3 flex flex-wrap gap-x-5">
        {otherMethods.map(([id, label]) => (
          <label key={id} className="flex min-h-11 items-center gap-2 text-[0.875rem]">
            <input
              type="checkbox"
              className="size-4 accent-(--accent-ink)"
              checked={settings.methods.includes(id)}
              onChange={(event) =>
                setSettings({
                  ...settings,
                  methods: event.target.checked
                    ? [...settings.methods, id]
                    : settings.methods.filter((method) => method !== id),
                })
              }
            />
            {label}
          </label>
        ))}
      </div>
      <div className="mt-2 grid max-w-md gap-3">
        {reference("nequi", "Número de Nequi (opcional)")}
        {reference("breb", "Llave Bre-B (opcional)")}
      </div>
      {error && (
        <p role="alert" className="mt-3 text-[0.8125rem] text-destructive">
          {error}
        </p>
      )}
      <p role="status" className="mt-3 text-[0.8125rem]">
        {message}
      </p>
    </Card>
  );
}
