import { useState, type FormEvent } from "react";
import { Save } from "lucide-react";
import type { Row } from "@/backend/schema";
import { Button } from "@/components/ui/button";
import { Card, CardEyebrow, CardHeader } from "@/components/ui/card";
import { applyNow } from "@/sync/outbox";
import type { ReadClient } from "@/sync/read-business";
import { AccentChoice } from "./accent-choice";
import type { CashEntryMode, Feedback, PaymentTiming, RefundMode } from "./business-types";
import { IdentityFields } from "./identity-fields";
import { ModuleChoices } from "./module-choices";
import { OperationRules, type Rules } from "./operation-rules";

type Business = Row<"businesses">;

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
