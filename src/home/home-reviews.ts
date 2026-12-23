import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/backend/database.types";
import { permissions as permissionEntries, type Permission } from "@/business/business-types";
import { formatMinorUnits } from "@/business/money";
import type {
  AccountPaymentConflict,
  PendingCashReview,
  RefundReview,
  TimeReview,
  UnverifiedOperationReview,
} from "@/sales/sales-types";
import { salesStorage } from "@/sales/storage";

type Client = SupabaseClient<Database>;

export type ReviewKind = "refund" | "payment" | "time" | "unverified" | "close";

export type ReviewField = {
  key: string;
  label: string;
  type: "datetime";
  initial: string;
};

export type ReviewChoice = {
  id: string;
  label: string;
  effect: string;
  needs?: Permission;
  fields?: ReviewField[];
};

export type HomeReviewCase = {
  id: string;
  kind: ReviewKind;
  blocks: boolean;
  title: string;
  when: string;
  question: string;
  why: string;
  facts: readonly [string, string][];
  choices: ReviewChoice[];
  payload:
    | { kind: "refund"; review: RefundReview }
    | { kind: "payment"; conflict: AccountPaymentConflict }
    | { kind: "time"; review: TimeReview }
    | { kind: "unverified"; operation: UnverifiedOperationReview }
    | { kind: "close"; review: PendingCashReview };
};

export const reviewKindLabel: Record<ReviewKind, string> = {
  refund: "Conflicto de reembolso",
  payment: "Cobro duplicado",
  time: "Hora dudosa",
  unverified: "Fuera de vigencia",
  close: "Cierre incompleto",
};

export const permissionLabelMap = Object.fromEntries(permissionEntries) as Record<
  Permission,
  string
>;

const sourceNames: Record<string, string> = {
  account: "Apertura de cuenta",
  item: "Producto en cuenta",
  delivery: "Entrega",
  payment: "Cobro",
  refund: "Reembolso",
  cancel: "Cancelación",
  cash_movement: "Movimiento de caja",
};

type FormatContext = {
  currency?: string;
  locale: string;
  time_zone?: string;
};

function money(minor: string | number, business: FormatContext) {
  return business.currency
    ? formatMinorUnits(BigInt(minor), business.currency, business.locale)
    : String(minor);
}

function shortTime(iso: string, business: FormatContext) {
  return new Intl.DateTimeFormat(business.locale, {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: business.time_zone,
  }).format(new Date(iso));
}

function shortDateTime(iso: string, business: FormatContext) {
  return new Intl.DateTimeFormat(business.locale, {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: business.time_zone,
  }).format(new Date(iso));
}

function localDatetimeInput(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function buildHomeReviewCases(
  queues: {
    refunds?: RefundReview[] | null;
    payments?: AccountPaymentConflict[] | null;
    times?: TimeReview[] | null;
    unverified?: UnverifiedOperationReview[] | null;
    closes?: PendingCashReview[] | null;
  },
  business: FormatContext,
): HomeReviewCase[] {
  const cases: HomeReviewCase[] = [];

  for (const review of queues.refunds ?? []) {
    const latest = review.refunds[0];
    const facts: [string, string][] = review.refunds.map((refund, index) => [
      `Reembolso ${index + 1}`,
      `${money(refund.amount_minor_units, business)} · ${refund.actor} · ${shortTime(refund.recorded_at, business)}`,
    ]);
    if (latest?.reason) facts.push(["Motivo registrado", latest.reason]);
    cases.push({
      id: `refund:${review.payment_id}`,
      kind: "refund",
      blocks: true,
      title: review.account_name,
      when: latest ? shortTime(latest.received_at, business) : "",
      question: "¿Se devolvió el dinero una vez o dos?",
      why: "Llegaron dos reembolsos sobre el mismo cobro. El cierre de caja espera tu decisión.",
      facts,
      choices: [
        ...review.refunds.map((refund, index) => ({
          id: `duplicate:${refund.operation_id}`,
          label: `Duplicado: excluir reembolso ${index + 1} (${money(refund.amount_minor_units, business)})`,
          effect: "Conserva ambos registros en el historial y descuenta solo una devolución.",
          needs: "cash.collect" as Permission,
        })),
        {
          id: "two_returns",
          label: "Fueron dos devoluciones físicas",
          effect: "Mantiene ambas salidas de efectivo en el cuadre de caja.",
          needs: "cash.collect",
        },
      ],
      payload: { kind: "refund", review },
    });
  }

  for (const review of queues.times ?? []) {
    const label = sourceNames[review.source] ?? review.source;
    cases.push({
      id: `time:${review.source}:${review.operation_id}`,
      kind: "time",
      blocks: true,
      title: `${label} · ${review.actor}`,
      when: shortTime(review.received_at, business),
      question: "¿Qué hora vale para esta operación?",
      why: "La hora declarada difiere más de cinco minutos de la recepción o cae en una jornada cerrada.",
      facts: [
        ["Operado", shortDateTime(review.recorded_at, business)],
        ["Recibido", shortDateTime(review.received_at, business)],
        ["Jornada", review.operational_day],
        ["Registró", review.actor],
      ],
      choices: [
        {
          id: "accepted",
          label: "Confirmar hora recibida",
          effect: "Conserva la hora registrada por el servidor y desbloquea el cierre.",
        },
        {
          id: "corrected",
          label: "Corregir la hora",
          effect: "Ajusta la hora operativa conservando el registro original.",
          fields: [
            {
              key: "correctedAt",
              label: "Hora corregida",
              type: "datetime",
              initial: localDatetimeInput(review.received_at),
            },
          ],
        },
      ],
      payload: { kind: "time", review },
    });
  }

  for (const conflict of (queues.payments ?? []).filter((item) => item.status === "pending")) {
    cases.push({
      id: `payment:${conflict.operation_id}`,
      kind: "payment",
      blocks: false,
      title: conflict.account_name,
      when: shortTime(conflict.created_at, business),
      question: "¿Se cobró una vez o dos?",
      why: "La nube ya tenía un cobro y llegó un segundo intento desde una sesión sin conexión.",
      facts: [
        ["Cobro en la nube", money(conflict.account_total_minor_units, business)],
        ["Segundo intento", money(conflict.received_minor_units, business)],
        ["Registró", conflict.actor],
      ],
      choices: [
        {
          id: "duplicate",
          label: "Fue un reintento duplicado",
          effect: "No añade efectivo a la caja y cierra el conflicto.",
        },
        {
          id: "two_collections",
          label: "Se recibió dos veces",
          effect: "Registra el segundo cobro físico como entrada en la caja abierta.",
          needs: "cash.collect",
        },
      ],
      payload: { kind: "payment", conflict },
    });
  }

  for (const operation of (queues.unverified ?? []).filter((item) => item.status === "pending")) {
    const label = sourceNames[operation.source] ?? operation.source;
    const perm: Permission =
      operation.source === "account" ||
      operation.source === "item" ||
      operation.source === "delivery" ||
      operation.source === "cancel"
        ? "orders.write"
        : "cash.collect";
    cases.push({
      id: `unverified:${operation.operation_id}`,
      kind: "unverified",
      blocks: false,
      title: `${label} · ${operation.actor}`,
      when: shortTime(operation.received_at, business),
      question: "¿Esta operación ocurrió de verdad?",
      why: "Se registró sin conexión después de vencer o revocar la autorización vigente.",
      facts: [
        ["Tipo", label],
        ["Registró", operation.actor],
        ["Operado", shortDateTime(operation.recorded_at, business)],
        ["Recibido", shortDateTime(operation.received_at, business)],
      ],
      choices: [
        {
          id: "accepted",
          label: "Aceptar para sincronizar",
          effect: "Marca la operación como válida para aplicarla al sincronizar.",
          needs: perm,
        },
        {
          id: "rejected",
          label: "Rechazar",
          effect: "Descarta la operación conservando el registro y tu motivo en el historial.",
        },
      ],
      payload: { kind: "unverified", operation },
    });
  }

  for (const review of queues.closes ?? []) {
    cases.push({
      id: `close:${review.register_id}`,
      kind: "close",
      blocks: false,
      title: `Cierre del ${shortDateTime(review.closed_at, business)}`,
      when: shortTime(review.closed_at, business),
      question: "¿Cómo queda este cierre incompleto?",
      why: "La caja cerró con un dispositivo pendiente o declarado perdido; faltan posibles operaciones locales.",
      facts: [
        ["Cerrada", shortDateTime(review.closed_at, business)],
        ["Diferencia", money(review.difference_minor_units, business)],
        ["Motivo del cierre", review.reason],
      ],
      choices: [
        {
          id: "irrecoverable",
          label: "Declarar operaciones irrecuperables",
          effect: "Resuelve la revisión conservando el motivo sin inventar ventas ni movimientos.",
          needs: "operations.review",
        },
      ],
      payload: { kind: "close", review },
    });
  }

  return cases.sort((a, b) => Number(b.blocks) - Number(a.blocks));
}

export async function resolveHomeReviewCase({
  client,
  businessId,
  deviceId,
  actorId,
  reviewCase,
  choiceId,
  values,
  reason,
}: {
  client: Client;
  businessId: string;
  deviceId: string;
  actorId: string | null;
  reviewCase: HomeReviewCase;
  choiceId: string;
  values: Record<string, string>;
  reason: string;
}): Promise<{ ok: true; message: string } | { ok: false; error: string }> {
  const cleanReason = reason.trim();
  if (!cleanReason) return { ok: false, error: "Escribe el motivo de la decisión." };

  switch (reviewCase.payload.kind) {
    case "refund": {
      const outcome = choiceId.startsWith("duplicate:") ? "duplicate" : "two_returns";
      const duplicateId = choiceId.startsWith("duplicate:")
        ? choiceId.slice("duplicate:".length)
        : null;
      const { error } = await client.rpc("review_business_refund_conflict", {
        p_business_id: businessId,
        p_payment_id: reviewCase.payload.review.payment_id,
        p_outcome: outcome,
        p_duplicate_operation_id: duplicateId,
        p_reason: cleanReason,
      });
      if (error) return { ok: false, error: error.message };
      return {
        ok: true,
        message:
          outcome === "duplicate"
            ? "Reembolso duplicado conciliado y guardado en el historial."
            : "Ambas devoluciones se conservaron en el cuadre de caja.",
      };
    }

    case "time": {
      const decision = choiceId === "corrected" ? "corrected" : "accepted";
      const correctedAt =
        decision === "corrected" && values.correctedAt
          ? new Date(values.correctedAt).toISOString()
          : null;
      if (decision === "corrected" && !correctedAt) {
        return { ok: false, error: "Indica la hora corregida." };
      }
      const { error } = await client.rpc("review_business_operation_time", {
        p_business_id: businessId,
        p_source: reviewCase.payload.review.source,
        p_operation_id: reviewCase.payload.review.operation_id,
        p_decision: decision,
        p_corrected_at: correctedAt,
        p_reason: cleanReason,
      });
      if (error) return { ok: false, error: error.message };
      return { ok: true, message: "Hora revisada y conservada en el historial." };
    }

    case "payment": {
      if (!actorId) return { ok: false, error: "No hay una persona activa en este dispositivo." };
      const outcome = choiceId === "two_collections" ? "two_collections" : "duplicate";
      const { error } = await client.rpc("review_business_account_payment_conflict", {
        p_operation_id: reviewCase.payload.conflict.operation_id,
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: actorId,
        p_outcome: outcome,
        p_reason: cleanReason,
      });
      if (error) return { ok: false, error: error.message };
      await salesStorage
        .updateOperation(reviewCase.payload.conflict.operation_id, {
          status: "resolved",
          error:
            outcome === "duplicate"
              ? "Conciliado como cobro duplicado."
              : "Segundo cobro físico registrado en caja.",
        })
        .catch(() => {});
      return {
        ok: true,
        message:
          outcome === "duplicate"
            ? "Cobro confirmado como duplicado; no se añadió efectivo."
            : "Segundo cobro físico registrado como entrada de caja.",
      };
    }

    case "unverified": {
      const decision = choiceId === "rejected" ? "rejected" : "accepted";
      const { operation } = reviewCase.payload;
      const { error } = await client.rpc("review_business_unverified_operation", {
        p_business_id: businessId,
        p_operation_id: operation.operation_id,
        p_decision: decision,
        p_corrected_payload: null,
        p_reason: cleanReason,
      });
      if (error) return { ok: false, error: error.message };
      if (operation.device_id === deviceId) {
        await salesStorage
          .updateOperation(operation.operation_id, {
            status: decision === "rejected" ? "rejected" : "pending",
            payload: operation.payload,
            error: undefined,
          })
          .catch(() => {});
      }
      return {
        ok: true,
        message:
          decision === "rejected"
            ? "Operación rechazada y conservada en el historial."
            : "Operación aceptada para sincronizar.",
      };
    }

    case "close": {
      const { error } = await client.rpc("resolve_business_cash_review", {
        p_business_id: businessId,
        p_register_id: reviewCase.payload.review.register_id,
        p_outcome: "irrecoverable",
        p_reason: cleanReason,
      });
      if (error) return { ok: false, error: error.message };
      return {
        ok: true,
        message: "Cierre incompleto resuelto como irrecuperable con historial.",
      };
    }
  }
}
