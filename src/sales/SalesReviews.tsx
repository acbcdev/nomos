import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { formatMinorUnits } from "@/business/money";
import { State } from "@/business/Page";
import { salesStorage } from "./storage";
import {
  unverifiedCorrectionFields,
  unverifiedFieldLabels,
  type AccountPaymentConflict,
  type BusinessTable,
  type CashReviewHistory as CashReviewEntry,
  type PendingCashReview,
  type RefundReview,
  type RefundReviewHistory,
  type ReviewQueues,
  type SalesContext,
  type TimeReview,
  type TimeReviewHistory,
  type UnverifiedOperationReview,
  type UnverifiedOperationHistory,
} from "./sales-types";

export function UnverifiedReviews({
  ctx,
  unverifiedReviews,
  unverifiedReviewHistory,
}: {
  ctx: SalesContext;
  unverifiedReviews: UnverifiedOperationReview[];
  unverifiedReviewHistory: UnverifiedOperationHistory[];
}) {
  const {
    client,
    business,
    device,
    localPerson,
    working,
    perform,
    fail,
    confirm,
    markReviewQueueChanged,
  } = ctx;
  const [unverifiedReviewReasons, setUnverifiedReviewReasons] = useState<Record<string, string>>(
    {},
  );
  const [unverifiedCorrectionValues, setUnverifiedCorrectionValues] = useState<
    Record<string, Record<string, string>>
  >({});

  async function reviewUnverifiedOperation(
    operation: UnverifiedOperationReview,
    decision: "accepted" | "corrected" | "rejected",
  ) {
    const reason = unverifiedReviewReasons[operation.operation_id]?.trim();
    if (!reason) {
      fail("Escribe el motivo de la decisión.");
      return;
    }
    const permission =
      operation.source === "account" ||
      operation.source === "item" ||
      operation.source === "delivery" ||
      operation.source === "cancel"
        ? "orders.write"
        : "cash.collect";
    if (decision !== "rejected" && !localPerson?.permissions[permission]) {
      fail("Tu persona necesita el permiso de la operación además de operations.review.");
      return;
    }
    const correctedPayload = decision === "corrected" ? { ...operation.payload } : null;
    if (correctedPayload) {
      for (const field of unverifiedCorrectionFields[operation.source] ?? []) {
        const edited = unverifiedCorrectionValues[operation.operation_id]?.[field.key];
        if (edited === undefined) continue;
        if (field.type === "number") {
          if (edited === "" && operation.payload[field.key] === null) {
            correctedPayload[field.key] = null;
            continue;
          }
          if (!/^(0|[1-9][0-9]*)$/.test(edited)) {
            fail(`Corrige ${field.label} con un entero válido.`);
            return;
          }
          correctedPayload[field.key] =
            field.key === "amount" || field.key === "received" ? edited : Number(edited);
        } else if (field.key === "delivered") correctedPayload[field.key] = edited === "true";
        else correctedPayload[field.key] = edited;
      }
    }
    await perform(async () => {
      fail("");
      const { error } = await client.rpc("review_business_unverified_operation", {
        p_business_id: business.id,
        p_operation_id: operation.operation_id,
        p_decision: decision,
        p_corrected_payload: correctedPayload as import("@/backend/database.types").Json | null,
        p_reason: reason,
      });
      if (error) fail(error.message);
      else {
        if (operation.device_id === device) {
          await salesStorage.updateOperation(operation.operation_id, {
            status: decision === "rejected" ? "rejected" : "pending",
            payload: correctedPayload ?? operation.payload,
            error: undefined,
          });
        }
        setUnverifiedReviewReasons((current) => ({ ...current, [operation.operation_id]: "" }));
        markReviewQueueChanged();
        confirm(
          decision === "rejected"
            ? "Operación rechazada con historial; la copia local se conserva."
            : decision === "corrected"
              ? "Corrección guardada; el celular original debe sincronizarla para aplicarla."
              : "Operación aceptada; el celular original debe sincronizarla para aplicarla.",
        );
      }
    });
  }
  return (
    <div>
      <h3>Operaciones no verificadas</h3>
      <p>
        Operaciones creadas después de revocar o vencer el celular. Aprobar o corregir requiere
        también el permiso de la operación; rechazar conserva el registro y el motivo.
      </p>
      {unverifiedReviews.map((operation) => (
        <article key={operation.operation_id} className="member-card">
          <strong>
            {operation.source} · {operation.actor} · {operation.device_name ?? operation.device_id}
          </strong>
          <p>
            Operado {new Date(operation.recorded_at).toLocaleString(business.locale)} · recibido{" "}
            {new Date(operation.received_at).toLocaleString(business.locale)} · Estado:{" "}
            {operation.status === "pending"
              ? "pendiente"
              : operation.status === "accepted"
                ? "aceptada para sincronizar"
                : "corregida para sincronizar"}
          </p>
          <dl>
            {Object.entries(operation.payload).map(([key, value]) => (
              <div key={key}>
                <dt>{unverifiedFieldLabels[key] ?? key}</dt>
                <dd>{typeof value === "string" ? value : JSON.stringify(value)}</dd>
              </div>
            ))}
          </dl>
          {operation.review_reason && <p>Decisión anterior: {operation.review_reason}</p>}
          {(unverifiedCorrectionFields[operation.source] ?? []).map((field) => (
            <Field key={field.key}>
              <FieldLabel htmlFor={`unverified-correction-${operation.operation_id}-${field.key}`}>
                {field.label}
              </FieldLabel>
              {field.type === "select" ? (
                <select
                  id={`unverified-correction-${operation.operation_id}-${field.key}`}
                  value={
                    unverifiedCorrectionValues[operation.operation_id]?.[field.key] ??
                    (operation.payload[field.key] === null
                      ? ""
                      : String(operation.payload[field.key] ?? ""))
                  }
                  onChange={(event) =>
                    setUnverifiedCorrectionValues((current) => ({
                      ...current,
                      [operation.operation_id]: {
                        ...current[operation.operation_id],
                        [field.key]: event.target.value,
                      },
                    }))
                  }
                >
                  <option value="">Conservar valor</option>
                  {field.options?.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              ) : (
                <Input
                  id={`unverified-correction-${operation.operation_id}-${field.key}`}
                  type={field.type}
                  value={
                    unverifiedCorrectionValues[operation.operation_id]?.[field.key] ??
                    (operation.payload[field.key] === null
                      ? ""
                      : String(operation.payload[field.key] ?? ""))
                  }
                  onChange={(event) =>
                    setUnverifiedCorrectionValues((current) => ({
                      ...current,
                      [operation.operation_id]: {
                        ...current[operation.operation_id],
                        [field.key]: event.target.value,
                      },
                    }))
                  }
                />
              )}
            </Field>
          ))}
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor={`unverified-reason-${operation.operation_id}`}>
                Motivo
              </FieldLabel>
              <Input
                id={`unverified-reason-${operation.operation_id}`}
                value={unverifiedReviewReasons[operation.operation_id] ?? ""}
                onChange={(event) =>
                  setUnverifiedReviewReasons((current) => ({
                    ...current,
                    [operation.operation_id]: event.target.value,
                  }))
                }
                maxLength={500}
              />
            </Field>
            <div className="sales-actions">
              <Button
                type="button"
                variant="outline"
                disabled={working || !unverifiedReviewReasons[operation.operation_id]?.trim()}
                onClick={() => void reviewUnverifiedOperation(operation, "rejected")}
              >
                Rechazar
              </Button>
              {(unverifiedCorrectionFields[operation.source] ?? []).length > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={
                    working ||
                    !unverifiedReviewReasons[operation.operation_id]?.trim() ||
                    !localPerson?.permissions[
                      operation.source === "account" ||
                      operation.source === "item" ||
                      operation.source === "delivery" ||
                      operation.source === "cancel"
                        ? "orders.write"
                        : "cash.collect"
                    ]
                  }
                  onClick={() => void reviewUnverifiedOperation(operation, "corrected")}
                >
                  Corregir y sincronizar
                </Button>
              )}
              <Button
                type="button"
                disabled={
                  working ||
                  !unverifiedReviewReasons[operation.operation_id]?.trim() ||
                  !localPerson?.permissions[
                    operation.source === "account" ||
                    operation.source === "item" ||
                    operation.source === "delivery" ||
                    operation.source === "cancel"
                      ? "orders.write"
                      : "cash.collect"
                  ]
                }
                onClick={() => void reviewUnverifiedOperation(operation, "accepted")}
              >
                Aceptar para sincronizar
              </Button>
            </div>
          </FieldGroup>
        </article>
      ))}
      {unverifiedReviewHistory.length > 0 && (
        <div className="sales-history">
          <p className="eyebrow">HISTORIAL DE OPERACIONES</p>
          {unverifiedReviewHistory.map((entry) => (
            <p key={`${entry.operation_id}:${entry.reviewed_at}`}>
              {entry.source} · {entry.operation_id.slice(0, 8)} · {entry.decision} · {entry.reason}{" "}
              · {entry.reviewed_by} ({entry.permission}) ·{" "}
              {new Date(entry.reviewed_at).toLocaleString(business.locale)}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

export function TimeReviews({
  ctx,
  timeReviews,
  timeReviewHistory,
  hasCash,
  onReviewed,
}: {
  ctx: SalesContext;
  timeReviews: TimeReview[];
  timeReviewHistory: TimeReviewHistory[];
  hasCash: boolean;
  onReviewed: (queue: TimeReview[], history: TimeReviewHistory[]) => void;
}) {
  const { client, business, working, perform, fail, confirm, refresh } = ctx;
  const [reviewTimes, setReviewTimes] = useState<Record<string, string>>({});
  const [timeReviewReasons, setTimeReviewReasons] = useState<Record<string, string>>({});

  async function reviewOperationTime(operation: TimeReview, decision: "accepted" | "corrected") {
    const key = `${operation.source}:${operation.operation_id}`;
    const reason = timeReviewReasons[key]?.trim();
    if (!reason) {
      fail("Escribe el motivo de la revisión.");
      return;
    }
    const localTime = reviewTimes[key];
    const correctedAt =
      decision === "corrected" && localTime ? new Date(localTime).toISOString() : null;
    if (decision === "corrected" && !correctedAt) {
      fail("Indica la hora corregida.");
      return;
    }
    await perform(async () => {
      fail("");
      const { error } = await client.rpc("review_business_operation_time", {
        p_business_id: business.id,
        p_source: operation.source,
        p_operation_id: operation.operation_id,
        p_decision: decision,
        p_corrected_at: correctedAt,
        p_reason: reason,
      });
      if (error) fail(error.message);
      else {
        setTimeReviewReasons((current) => ({ ...current, [key]: "" }));
        const [queue, history] = await Promise.all([
          client.rpc("list_business_time_review_queue", { p_business_id: business.id }),
          client.rpc("list_business_operation_time_review_history", { p_business_id: business.id }),
        ]);
        if (queue.error) fail(queue.error.message);
        else if (history.error) fail(history.error.message);
        else {
          onReviewed(queue.data as TimeReview[], history.data as TimeReviewHistory[]);
          if (hasCash) await refresh();
          confirm("Hora revisada y conservada en el historial.");
        }
      }
    });
  }
  return (
    <div>
      <h3>Horas dudosas</h3>
      <p>
        El celular aporta la hora declarada; el servidor conserva la hora de recepción. Una
        diferencia superior a cinco minutos o una operación que cae en una jornada ya cerrada
        requiere revisión.
      </p>
      {timeReviews.map((operation) => {
        const key = `${operation.source}:${operation.operation_id}`;
        const reason = timeReviewReasons[key] ?? "";
        return (
          <article key={key} className="member-card">
            <strong>
              {operation.source} · {operation.actor} · {operation.device_id}
            </strong>
            <p>
              Operado {new Date(operation.recorded_at).toLocaleString(business?.locale)} · recibido{" "}
              {new Date(operation.received_at).toLocaleString(business?.locale)} · jornada{" "}
              {operation.operational_day}
            </p>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor={`review-reason-${operation.operation_id}`}>Motivo</FieldLabel>
                <Input
                  id={`review-reason-${operation.operation_id}`}
                  value={reason}
                  onChange={(event) =>
                    setTimeReviewReasons((current) => ({ ...current, [key]: event.target.value }))
                  }
                  maxLength={500}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor={`review-time-${operation.operation_id}`}>
                  Hora corregida
                </FieldLabel>
                <Input
                  id={`review-time-${operation.operation_id}`}
                  type="datetime-local"
                  value={reviewTimes[key] ?? ""}
                  onChange={(event) => {
                    setReviewTimes((current) => ({
                      ...current,
                      [key]: event.target.value,
                    }));
                  }}
                />
              </Field>
              <div className="sales-actions">
                <Button
                  type="button"
                  variant="outline"
                  disabled={working || !ctx.isOnline || !reason.trim()}
                  onClick={() => void reviewOperationTime(operation, "accepted")}
                >
                  Confirmar hora recibida
                </Button>
                <Button
                  type="button"
                  disabled={working || !ctx.isOnline || !reason.trim() || !reviewTimes[key]}
                  onClick={() => void reviewOperationTime(operation, "corrected")}
                >
                  Corregir hora
                </Button>
              </div>
            </FieldGroup>
          </article>
        );
      })}
      {timeReviewHistory.length > 0 && (
        <div className="sales-history">
          <p className="eyebrow">HISTORIAL DE REVISIÓN</p>
          {timeReviewHistory.map((entry) => (
            <p key={`${entry.source}:${entry.operation_id}:${entry.reviewed_at}`}>
              {entry.source} · {entry.operation_id.slice(0, 8)} ·{" "}
              {entry.decision === "accepted" ? "Hora confirmada" : "Hora corregida"} ·{" "}
              {new Date(entry.previous_recorded_at).toLocaleString(business?.locale)}
              {entry.corrected_recorded_at
                ? ` → ${new Date(entry.corrected_recorded_at).toLocaleString(business?.locale)}`
                : ""}{" "}
              · {entry.reason} · {entry.reviewed_by} ({entry.permission}) ·{" "}
              {new Date(entry.reviewed_at).toLocaleString(business?.locale)}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

export function CashReviews({
  ctx,
  pendingCashReviews,
}: {
  ctx: SalesContext;
  pendingCashReviews: PendingCashReview[];
}) {
  const { client, business, localPerson, working, perform, fail, confirm, markReviewQueueChanged } =
    ctx;
  const [cashReviewReasons, setCashReviewReasons] = useState<Record<string, string>>({});

  async function resolveCashReview(review: PendingCashReview) {
    const reason = cashReviewReasons[review.register_id]?.trim();
    if (!reason) {
      fail("Escribe el motivo para declarar irrecuperables las operaciones locales.");
      return;
    }
    await perform(async () => {
      fail("");
      const { error } = await client.rpc("resolve_business_cash_review", {
        p_business_id: business.id,
        p_register_id: review.register_id,
        p_outcome: "irrecoverable",
        p_reason: reason,
      });
      if (error) fail(error.message);
      else {
        setCashReviewReasons((current) => ({ ...current, [review.register_id]: "" }));
        markReviewQueueChanged();
        confirm(
          "El cierre quedó resuelto como irrecuperable con motivo e historial. No se reconstruyeron operaciones ausentes.",
        );
      }
    });
  }
  return (
    <div>
      <h3>Cierres incompletos por celular perdido</h3>
      <p>
        Estas cajas admiten operaciones no verificadas de celulares perdidos y no se consideran
        completas.
      </p>
      {pendingCashReviews.map((review) => {
        const reason = cashReviewReasons[review.register_id] ?? "";
        return (
          <article key={review.register_id} className="member-card">
            <strong>
              Caja {review.register_id.slice(0, 8)} · cerrada{" "}
              {new Date(review.closed_at).toLocaleString(business?.locale)}
            </strong>
            <p>
              Celulares: {review.unresolved_device_ids.join(", ")} · diferencia registrada{" "}
              {formatMinorUnits(
                BigInt(review.difference_minor_units),
                business!.currency,
                business!.locale,
              )}
            </p>
            <p>Motivo del cierre: {review.reason}</p>
            {localPerson?.permissions["operations.review"] && (
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor={`cash-review-reason-${review.register_id}`}>
                    Motivo de declarar irrecuperables las operaciones
                  </FieldLabel>
                  <Input
                    id={`cash-review-reason-${review.register_id}`}
                    value={reason}
                    onChange={(event) =>
                      setCashReviewReasons((current) => ({
                        ...current,
                        [review.register_id]: event.target.value,
                      }))
                    }
                    maxLength={500}
                  />
                </Field>
                <Button
                  type="button"
                  variant="outline"
                  disabled={working || !ctx.isOnline || !reason.trim()}
                  onClick={() => void resolveCashReview(review)}
                >
                  Declarar operaciones irrecuperables
                </Button>
              </FieldGroup>
            )}
          </article>
        );
      })}
    </div>
  );
}

export function CashReviewHistory({
  ctx,
  cashReviewHistory,
}: {
  ctx: SalesContext;
  cashReviewHistory: CashReviewEntry[];
}) {
  const { business } = ctx;

  return (
    <div>
      <h3>Historial de cierres</h3>
      {cashReviewHistory.map((entry) => (
        <p key={`${entry.register_id}:${entry.reviewed_at}`}>
          Caja {entry.register_id.slice(0, 8)} · irrecuperable · {entry.reason} ·{" "}
          {entry.reviewed_by} ({entry.permission}) ·{" "}
          {new Date(entry.reviewed_at).toLocaleString(business?.locale)}
        </p>
      ))}
    </div>
  );
}

export function RefundReviews({
  ctx,
  refundReviews,
  refundReviewHistory,
  onReviewed,
}: {
  ctx: SalesContext;
  refundReviews: RefundReview[];
  refundReviewHistory: RefundReviewHistory[];
  onReviewed: (queue: RefundReview[], history: RefundReviewHistory[]) => void;
}) {
  const { client, business, localPerson, working, perform, fail, confirm, refresh } = ctx;
  const [refundReviewReasons, setRefundReviewReasons] = useState<Record<string, string>>({});

  async function reviewRefundConflict(
    review: RefundReview,
    outcome: "duplicate" | "two_returns",
    duplicateOperationId: string | null,
  ) {
    const reason = refundReviewReasons[review.payment_id]?.trim();
    if (!reason) {
      fail("Escribe el motivo de la revisión.");
      return;
    }
    await perform(async () => {
      fail("");
      const { error } = await client.rpc("review_business_refund_conflict", {
        p_business_id: business.id,
        p_payment_id: review.payment_id,
        p_outcome: outcome,
        p_duplicate_operation_id: duplicateOperationId,
        p_reason: reason,
      });
      if (error) fail(error.message);
      else {
        setRefundReviewReasons((current) => ({ ...current, [review.payment_id]: "" }));
        const [queue, history] = await Promise.all([
          client.rpc("list_business_refund_review_queue", { p_business_id: business.id }),
          client.rpc("list_business_refund_review_history", { p_business_id: business.id }),
        ]);
        if (queue.error) fail(queue.error.message);
        else if (history.error) fail(history.error.message);
        else {
          onReviewed(queue.data as RefundReview[], history.data as RefundReviewHistory[]);
          await refresh();
          confirm(
            outcome === "duplicate"
              ? "Reembolso duplicado conciliado; ambos registros permanecen en el historial."
              : "Se conservaron ambos reembolsos como devoluciones físicas distintas.",
          );
        }
      }
    });
  }
  return (
    <div>
      <h3>Conflictos de reembolso</h3>
      <p>
        Elige si se registró dos veces el mismo movimiento o si ocurrieron dos devoluciones físicas.
        Resolver requiere permiso para revisar y para conciliar efectivo.
        {!localPerson?.permissions["cash.collect"]
          ? " Tu rol puede consultar, pero no conciliar efectivo."
          : ""}
      </p>
      {refundReviews.map((review) => {
        const reason = refundReviewReasons[review.payment_id] ?? "";
        return (
          <article key={review.payment_id} className="member-card">
            <strong>
              {review.account_name} · cobro {review.payment_id.slice(0, 8)}
            </strong>
            {review.refunds.map((refund) => (
              <p key={refund.operation_id}>
                {formatMinorUnits(
                  BigInt(refund.amount_minor_units),
                  business.currency,
                  business.locale,
                )}{" "}
                · {refund.reason} · {refund.actor} · {refund.device_id} · Operado{" "}
                {new Date(refund.recorded_at).toLocaleString(business.locale)} · recibido{" "}
                {new Date(refund.received_at).toLocaleString(business.locale)}
              </p>
            ))}
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor={`refund-review-reason-${review.payment_id}`}>
                  Motivo
                </FieldLabel>
                <Input
                  id={`refund-review-reason-${review.payment_id}`}
                  value={reason}
                  onChange={(event) =>
                    setRefundReviewReasons((current) => ({
                      ...current,
                      [review.payment_id]: event.target.value,
                    }))
                  }
                  maxLength={500}
                />
              </Field>
              <div className="sales-actions">
                {review.refunds.map((refund) => (
                  <Button
                    key={refund.operation_id}
                    type="button"
                    variant="outline"
                    disabled={
                      working ||
                      !ctx.isOnline ||
                      !localPerson?.permissions["cash.collect"] ||
                      !reason.trim()
                    }
                    onClick={() =>
                      void reviewRefundConflict(review, "duplicate", refund.operation_id)
                    }
                  >
                    Duplicado: excluir {refund.operation_id.slice(0, 8)}
                  </Button>
                ))}
                <Button
                  type="button"
                  disabled={
                    working ||
                    !ctx.isOnline ||
                    !localPerson?.permissions["cash.collect"] ||
                    !reason.trim()
                  }
                  onClick={() => void reviewRefundConflict(review, "two_returns", null)}
                >
                  Fueron dos devoluciones
                </Button>
              </div>
            </FieldGroup>
          </article>
        );
      })}
      {refundReviewHistory.length > 0 && (
        <div className="sales-history">
          <p className="eyebrow">HISTORIAL DE CONCILIACIÓN</p>
          {refundReviewHistory.map((entry) => (
            <p key={`${entry.payment_id}:${entry.reviewed_at}`}>
              {entry.payment_id.slice(0, 8)} ·{" "}
              {entry.outcome === "duplicate"
                ? "Se identificó un registro duplicado"
                : "Dos devoluciones físicas"}{" "}
              · {entry.reason} · {entry.reviewed_by} ({entry.permission}) ·{" "}
              {new Date(entry.reviewed_at).toLocaleString(business.locale)}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

export function PaymentConflicts({
  ctx,
  accountPaymentConflicts,
  tables,
}: {
  ctx: SalesContext;
  accountPaymentConflicts: AccountPaymentConflict[];
  tables: BusinessTable[];
}) {
  const {
    client,
    business,
    device,
    actorId,
    localPerson,
    working,
    perform,
    fail,
    confirm,
    refresh,
    recountPendingSales,
    markReviewQueueChanged,
  } = ctx;
  const [accountPaymentConflictReasons, setAccountPaymentConflictReasons] = useState<
    Record<string, string>
  >({});

  async function reviewAccountPaymentConflict(
    conflict: AccountPaymentConflict,
    outcome: "duplicate" | "two_collections",
  ) {
    const reason = accountPaymentConflictReasons[conflict.operation_id]?.trim();
    if (!reason) {
      fail("Escribe el motivo de la conciliación.");
      return;
    }
    if (outcome === "two_collections" && !localPerson?.permissions["cash.collect"]) {
      fail("Necesitas permiso de caja para registrar el segundo cobro físico.");
      return;
    }
    await perform(async () => {
      fail("");
      const { error } = await client.rpc("review_business_account_payment_conflict", {
        p_operation_id: conflict.operation_id,
        p_business_id: business.id,
        p_device_id: device,
        p_actor_id: actorId,
        p_outcome: outcome,
        p_reason: reason,
      });
      if (error) fail(error.message);
      else {
        await salesStorage.updateOperation(conflict.operation_id, {
          status: "resolved",
          error:
            outcome === "duplicate"
              ? "Conciliado como cobro duplicado."
              : "Segundo cobro físico registrado en caja.",
        });
        setAccountPaymentConflictReasons((current) => ({
          ...current,
          [conflict.operation_id]: "",
        }));
        markReviewQueueChanged();
        await refresh();
        confirm(
          outcome === "duplicate"
            ? "El cobro se confirmó como duplicado; no se añadió efectivo."
            : "El segundo cobro físico quedó registrado como entrada de caja.",
        );
      }
      await recountPendingSales();
    });
  }
  return (
    <section className="business-card">
      <h2>Conflictos de cobro por cuenta</h2>
      <p>
        La nube ya conserva un cobro y este celular intentó registrar otro. Confirma si fue un
        reintento duplicado o si también se recibió efectivo. No se genera un reembolso automático.
      </p>
      {accountPaymentConflicts.map((conflict) => (
        <article className="member-card" key={conflict.operation_id}>
          <strong>
            {conflict.account_name}
            {conflict.table_id
              ? ` · mesa ${tables.find((table) => table.id === conflict.table_id)?.name ?? "asignada"}`
              : ""}
          </strong>
          <p>
            Nube:{" "}
            {formatMinorUnits(
              BigInt(conflict.account_total_minor_units),
              business.currency,
              business.locale,
            )}{" "}
            · Efectivo declarado en este celular:{" "}
            {formatMinorUnits(
              BigInt(conflict.received_minor_units),
              business.currency,
              business.locale,
            )}{" "}
            · {conflict.actor} · {conflict.device_id}
          </p>
          {conflict.status === "pending" ? (
            <>
              <Field>
                <FieldLabel htmlFor={`payment-conflict-reason-${conflict.operation_id}`}>
                  Motivo de la conciliación
                </FieldLabel>
                <Input
                  id={`payment-conflict-reason-${conflict.operation_id}`}
                  value={accountPaymentConflictReasons[conflict.operation_id] ?? ""}
                  onChange={(event) =>
                    setAccountPaymentConflictReasons((current) => ({
                      ...current,
                      [conflict.operation_id]: event.target.value,
                    }))
                  }
                  maxLength={500}
                />
              </Field>
              <div className="sales-actions">
                <Button
                  type="button"
                  variant="outline"
                  disabled={
                    working || !accountPaymentConflictReasons[conflict.operation_id]?.trim()
                  }
                  onClick={() => void reviewAccountPaymentConflict(conflict, "duplicate")}
                >
                  Fue un reintento duplicado
                </Button>
                <Button
                  type="button"
                  disabled={
                    working ||
                    !accountPaymentConflictReasons[conflict.operation_id]?.trim() ||
                    !localPerson?.permissions["cash.collect"]
                  }
                  onClick={() => void reviewAccountPaymentConflict(conflict, "two_collections")}
                >
                  Se recibió dos veces
                </Button>
              </div>
            </>
          ) : (
            <p>
              Resuelto:{" "}
              {conflict.outcome === "duplicate"
                ? "reintento duplicado; sin entrada adicional"
                : "dos cobros físicos; entrada adicional registrada"}{" "}
              · {conflict.reason}
            </p>
          )}
        </article>
      ))}
    </section>
  );
}

/** Which review queues this person sees; the card shows when any applies and the device is online. */
function reviewVisibility(queues: ReviewQueues, permissions: Record<string, boolean> | undefined) {
  const review = Boolean(permissions?.["operations.review"]);
  const cashOpen = Boolean(permissions?.["cash.open"]);
  const pending = queues.pendingCashReviews.length > 0;
  const show = {
    unverified:
      review && (queues.unverifiedReviews.length > 0 || queues.unverifiedReviewHistory.length > 0),
    time: review && (queues.timeReviews.length > 0 || queues.timeReviewHistory.length > 0),
    pendingCash: (cashOpen || review) && pending,
    cashHistory: review && queues.cashReviewHistory.length > 0,
    refund: review && (queues.refundReviews.length > 0 || queues.refundReviewHistory.length > 0),
  };
  const visible =
    show.unverified || show.time || show.cashHistory || show.refund || (cashOpen && pending);
  return { show, visible };
}

export function SalesReviews({
  ctx,
  queues,
  hasCash,
  onTimeReviewed,
  onRefundReviewed,
}: {
  ctx: SalesContext;
  queues: ReviewQueues;
  hasCash: boolean;
  onTimeReviewed: (queue: TimeReview[], history: TimeReviewHistory[]) => void;
  onRefundReviewed: (queue: RefundReview[], history: RefundReviewHistory[]) => void;
}) {
  const {
    unverifiedReviews,
    unverifiedReviewHistory,
    timeReviews,
    timeReviewHistory,
    pendingCashReviews,
    cashReviewHistory,
    refundReviews,
    refundReviewHistory,
  } = queues;
  const { show, visible } = reviewVisibility(queues, ctx.localPerson?.permissions);
  if (!visible) return null;
  return (
    <section className="business-card">
      <h2>Por revisar</h2>
      {!ctx.isOnline && (
        <State tone="warn" className="mb-3">
          Sin conexión: resolver casos necesita red. Esto es lo último que se cargó.
        </State>
      )}
      {show.unverified && (
        <UnverifiedReviews
          ctx={ctx}
          unverifiedReviews={unverifiedReviews}
          unverifiedReviewHistory={unverifiedReviewHistory}
        />
      )}
      {show.time && (
        <TimeReviews
          ctx={ctx}
          timeReviews={timeReviews}
          timeReviewHistory={timeReviewHistory}
          hasCash={hasCash}
          onReviewed={onTimeReviewed}
        />
      )}
      {show.pendingCash && <CashReviews ctx={ctx} pendingCashReviews={pendingCashReviews} />}
      {show.cashHistory && <CashReviewHistory ctx={ctx} cashReviewHistory={cashReviewHistory} />}
      {show.refund && (
        <RefundReviews
          ctx={ctx}
          refundReviews={refundReviews}
          refundReviewHistory={refundReviewHistory}
          onReviewed={onRefundReviewed}
        />
      )}
    </section>
  );
}
