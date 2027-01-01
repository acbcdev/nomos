import { useState } from "react";
import { formatMinorUnits } from "@/business/money";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { SalesContext } from "./sales-model";
import type { SalesState } from "./use-sales";

/** What needs a person: operations the server rejected, and charges or refunds received twice. */
export function SalesPending({ ctx, sales }: { ctx: SalesContext; sales: SalesState }) {
  const { rejected, underReview } = sales;
  const [reason, setReason] = useState("");
  const review = ctx.can("payments.review") ? underReview : { payments: [], refunds: [] };
  if (!rejected.length && !review.payments.length && !review.refunds.length) return null;

  const money = (amount: number) =>
    formatMinorUnits(BigInt(amount), ctx.business.currency, ctx.business.locale);
  const resolve = (task: () => Promise<unknown>) =>
    void ctx.perform(async () => {
      if (!reason.trim()) return ctx.fail("Escribe por qué.");
      await task();
      setReason("");
    });

  return (
    <Card id="sales-pending" className="my-0">
      <h2>Por resolver</h2>
      {rejected.map((operation) => (
        <div key={operation.id} className="flex flex-wrap items-center justify-between gap-2">
          <p>
            No se pudo guardar en el negocio ·{" "}
            {new Date(operation.recordedAt).toLocaleString(ctx.business.locale)} · {operation.error}
          </p>
          <Button
            variant="outline"
            disabled={ctx.working}
            onClick={() => void sales.discard(operation.id)}
          >
            Descartar
          </Button>
        </div>
      ))}
      {(review.payments.length > 0 || review.refunds.length > 0) && (
        <Input
          aria-label="Motivo de la revisión"
          placeholder="Motivo"
          maxLength={500}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
      )}
      {review.payments.map((payment) => (
        <div key={payment.id} className="flex flex-wrap items-center justify-between gap-2">
          <p>Segundo cobro de una cuenta · {money(payment.amount!)}</p>
          {(
            [
              ["duplicate", "Fue duplicado"],
              ["collected", "Sí se cobró"],
            ] as const
          ).map(([outcome, label]) => (
            <Button
              key={outcome}
              variant="outline"
              disabled={ctx.working}
              onClick={() =>
                resolve(() =>
                  ctx.record("payment.review", { payment_id: payment.id!, outcome, reason }),
                )
              }
            >
              {label}
            </Button>
          ))}
        </div>
      ))}
      {review.refunds.map((refund) => (
        <div key={refund.id} className="flex flex-wrap items-center justify-between gap-2">
          <p>Reembolso de más · {money(refund.amount!)}</p>
          {(
            [
              ["duplicate", "Fue duplicado"],
              ["returned", "Sí se devolvió"],
            ] as const
          ).map(([outcome, label]) => (
            <Button
              key={outcome}
              variant="outline"
              disabled={ctx.working}
              onClick={() =>
                resolve(() =>
                  ctx.record("refund.review", { refund_id: refund.id!, outcome, reason }),
                )
              }
            >
              {label}
            </Button>
          ))}
        </div>
      ))}
    </Card>
  );
}
