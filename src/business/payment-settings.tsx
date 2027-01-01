import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardEyebrow, CardHeader } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { Row } from "@/backend/schema";
import { otherMethods, type OtherMethod, type PaymentSettings } from "@/sales/payment-methods";
import type { ReadClient } from "@/sync/read-business";
import { applyNow } from "@/sync/outbox";
import type { Feedback } from "./business-types";

/** Which methods besides cash the business accepts, and where that money should arrive. */
export function PaymentSettingsCard({
  client,
  business,
  feedback,
}: {
  client: ReadClient;
  business: Row<"businesses">;
  feedback: Feedback;
}) {
  const [settings, setSettings] = useState<PaymentSettings>({
    methods: business.payment_methods as OtherMethod[],
    nequi: business.nequi_account!,
    breb: business.breb_key!,
  });

  async function save(event: FormEvent) {
    event.preventDefault();
    await feedback.perform(async () => {
      feedback.fail("");
      const failure = await applyNow(client, business.id!, "business.save", {
        payment_methods: settings.methods,
        nequi_account: settings.nequi,
        breb_key: settings.breb,
      });
      if (failure) feedback.fail(failure);
      else feedback.confirm("Cobros guardados.");
    });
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
        <Button type="submit" disabled={feedback.working}>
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
    </Card>
  );
}
