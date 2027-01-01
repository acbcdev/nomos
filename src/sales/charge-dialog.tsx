import { formatInputMinorUnits } from "@/business/money";
import { CashKeypadDialog } from "./cash-keypad";
import type { PaymentSettings, PaymentVia } from "./payment-methods";
import type { SalesContext } from "./sales-model";

/** The charge sheet, the same for an account and for a ticket. */
export function ChargeDialog({
  ctx,
  title,
  total,
  exact,
  payment,
  onPay,
  onClose,
}: {
  ctx: SalesContext;
  title: string;
  total: bigint;
  /** The business takes the exact amount, so it is already written. */
  exact: boolean;
  payment: PaymentSettings;
  onPay: (received: string, via?: PaymentVia) => Promise<boolean | undefined>;
  onClose: () => void;
}) {
  return (
    <CashKeypadDialog
      open
      onOpenChange={(open) => !open && onClose()}
      mode="collect"
      title={title}
      referenceLabel="Total"
      referenceMinor={total}
      currency={ctx.business.currency}
      locale={ctx.business.locale}
      initialValue={
        exact ? formatInputMinorUnits(total, ctx.business.currency, ctx.business.locale) : ""
      }
      onConfirm={async (received) => void (await onPay(received))}
      // Other methods are checked by hand in an app, which needs connection too.
      payment={ctx.isOnline ? payment : undefined}
      onConfirmMethod={async (method, reference) => void (await onPay("", { method, reference }))}
    />
  );
}
