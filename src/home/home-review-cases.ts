import type { Row } from "@/backend/schema";
import { formatMinorUnits } from "@/business/money";
import type { Operations } from "@/sync/outbox";
import type { BusinessCopy } from "@/sync/read-business";

export type ReviewKind = "refund" | "payment";

export type HomeReviewCase = {
  id: string;
  kind: ReviewKind;
  title: string;
  when: string;
  question: string;
  why: string;
  facts: readonly [string, string][];
  choices: { id: string; label: string; effect: string }[];
  /** What the chosen answer records. */
  resolve: (
    choiceId: string,
    reason: string,
  ) =>
    | { type: "payment.review"; data: Operations["payment.review"] }
    | { type: "refund.review"; data: Operations["refund.review"] };
};

export const reviewKindLabel: Record<ReviewKind, string> = {
  refund: "Reembolso de más",
  payment: "Cobro duplicado",
};

/** The charges and refunds the server kept because they look repeated. */
export function buildHomeReviewCases(
  underReview: { payments: Row<"payments">[]; refunds: Row<"refunds">[] },
  copy: Pick<BusinessCopy, "accounts" | "payments" | "operations" | "member_names">,
  business: { currency: string; locale: string; time_zone?: string },
): HomeReviewCase[] {
  const money = (amount: number) =>
    formatMinorUnits(BigInt(amount), business.currency, business.locale);
  const made = (operationId: string) => {
    const operation = copy.operations.find(({ id }) => id === operationId);
    return {
      actor:
        copy.member_names.find(({ id }) => id === operation?.member_id)?.name ?? "Otro miembro",
      when: operation
        ? new Intl.DateTimeFormat(business.locale, {
            dateStyle: "short",
            timeStyle: "short",
            timeZone: business.time_zone,
          }).format(new Date(operation.recorded_at))
        : "",
    };
  };
  const accountName = (payment: Row<"payments"> | undefined) =>
    copy.accounts.find(({ id }) => id === payment?.account_id)?.name ?? "Cuenta";

  return [
    ...underReview.payments.map((payment): HomeReviewCase => {
      const { actor, when } = made(payment.operation_id);
      const first = copy.payments.find(
        (entry) => entry.account_id === payment.account_id && entry.status === "valid",
      );
      return {
        id: `payment:${payment.id}`,
        kind: "payment",
        title: accountName(payment),
        when,
        question: "¿Se cobró una vez o dos?",
        why: "La cuenta ya estaba cobrada cuando llegó este segundo cobro.",
        facts: [
          ...(first ? [["Primer cobro", money(first.amount)] as [string, string]] : []),
          ["Segundo cobro", money(payment.amount)],
          ["Registró", actor],
        ],
        choices: [
          {
            id: "duplicate",
            label: "Fue un cobro repetido",
            effect: "Deja de contar en la caja y queda en el historial.",
          },
          {
            id: "collected",
            label: "Se recibió dos veces",
            effect: "Conserva el dinero en la caja; después puedes reembolsarlo.",
          },
        ],
        resolve: (choiceId, reason) => ({
          type: "payment.review",
          data: {
            payment_id: payment.id,
            outcome: choiceId === "duplicate" ? "duplicate" : "collected",
            reason,
          },
        }),
      };
    }),
    ...underReview.refunds.map((refund): HomeReviewCase => {
      const { actor, when } = made(refund.operation_id);
      const payment = copy.payments.find(({ id }) => id === refund.payment_id);
      return {
        id: `refund:${refund.id}`,
        kind: "refund",
        title: accountName(payment),
        when,
        question: "¿Se devolvió el dinero una vez o dos?",
        why: "Los reembolsos de este cobro superan lo que se cobró.",
        facts: [
          ...(payment ? [["Cobro", money(payment.amount)] as [string, string]] : []),
          ["Reembolso", money(refund.amount)],
          ["Registró", actor],
          ["Motivo registrado", refund.reason],
        ],
        choices: [
          {
            id: "duplicate",
            label: "Fue un reembolso repetido",
            effect: "Deja de restar de la caja y queda en el historial.",
          },
          {
            id: "returned",
            label: "Se devolvió dos veces",
            effect: "Mantiene ambas salidas de dinero.",
          },
        ],
        resolve: (choiceId, reason) => ({
          type: "refund.review",
          data: {
            refund_id: refund.id,
            outcome: choiceId === "duplicate" ? "duplicate" : "returned",
            reason,
          },
        }),
      };
    }),
  ];
}
