import { Card, CardEyebrow, CardHeader } from "@/components/ui/card";
import { useState } from "react";
import type { FormEvent } from "react";
import { ReceiptText } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { methodLabel } from "./payment-methods";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { currencyScale, formatMinorUnits, parseMinorUnits } from "@/business/money";
import {
  ZERO,
  itemFullyRefunded,
  type CashRegister,
  type Receipt,
  type SalesContext,
} from "./sales-model";

export function SalesReceipt({
  ctx,
  receipt,
  onLinkAccount,
}: {
  ctx: SalesContext;
  receipt: Receipt;
  /** Missing while nobody may open accounts. */
  onLinkAccount?: () => void;
}) {
  const { business } = ctx;

  return (
    <Card className="my-0 border-0 bg-transparent p-0">
      <CardHeader>
        <div>
          <CardEyebrow>RECIBO INTERNO</CardEyebrow>
          <h2>
            <ReceiptText aria-hidden="true" /> {receipt.business.name}
          </h2>
        </div>
        <Badge variant={receipt.syncStatus === "pending" ? "outline" : "secondary"}>
          {receipt.syncStatus === "pending" ? "Cobrado · pendiente de sincronizar" : "Cobrado"}
        </Badge>
      </CardHeader>
      <p>
        {receipt.account.name} · Cobrado{" "}
        {receipt.paidAt && new Date(receipt.paidAt).toLocaleString(business.locale)}
      </p>
      <ul className="m-0 grid list-none gap-2.5 p-0 [&_li]:flex [&_li]:justify-between [&_li]:gap-4">
        {receipt.items.map((item) => (
          <li key={item.id}>
            <span>
              {item.quantity ? `${item.quantity} × ` : ""}
              {item.product_name}
            </span>
            <strong>
              {formatMinorUnits(
                BigInt(item.line_total_minor_units),
                receipt.business.currency,
                receipt.business.locale,
              )}
            </strong>
          </li>
        ))}
      </ul>
      <Separator />
      <p>
        Total{" "}
        <strong>
          {formatMinorUnits(
            BigInt(receipt.payment.total_minor_units),
            receipt.business.currency,
            receipt.business.locale,
          )}
        </strong>
      </p>
      {receipt.payment.method && receipt.payment.method !== "efectivo" ? (
        <p>
          Pagado por {methodLabel(receipt.payment.method)}
          {receipt.payment.reference ? ` · Referencia ${receipt.payment.reference}` : ""}
        </p>
      ) : (
        <p>
          Recibido{" "}
          {formatMinorUnits(
            BigInt(receipt.payment.received_minor_units),
            receipt.business.currency,
            receipt.business.locale,
          )}{" "}
          · Cambio{" "}
          {formatMinorUnits(
            BigInt(receipt.payment.change_minor_units),
            receipt.business.currency,
            receipt.business.locale,
          )}
        </p>
      )}
      <p>Responsable: {receipt.issuer} · Reemitir este recibo no crea otro cobro.</p>
      {onLinkAccount && (
        <Button variant="outline" onClick={onLinkAccount}>
          Abrir otra cuenta
        </Button>
      )}
    </Card>
  );
}

export function ReceiptCorrections({
  ctx,
  receipt,
  cash,
}: {
  ctx: SalesContext;
  receipt: Receipt;
  cash: CashRegister | null;
}) {
  return (
    <Card className="my-0 border-0 bg-transparent p-0">
      <RefundHistory ctx={ctx} receipt={receipt} />
      {cash && ctx.business.refund_mode !== "disabled" && (
        <RefundForm key={`refund-${receipt.payment.id}`} ctx={ctx} receipt={receipt} cash={cash} />
      )}
      {(receipt.payment.method ?? "efectivo") === "efectivo" && (
        <CorrectionForm key={`correction-${receipt.payment.id}`} ctx={ctx} receipt={receipt} />
      )}
      <ItemCancellationForm key={`cancel-${receipt.payment.id}`} ctx={ctx} receipt={receipt} />
    </Card>
  );
}

function RefundHistory({ ctx, receipt }: { ctx: SalesContext; receipt: Receipt }) {
  const { business } = ctx;
  if (!receipt.refunds?.length) return null;
  return (
    <div className="grid gap-2.5">
      <p>REEMBOLSOS REGISTRADOS</p>
      {receipt.refunds.map((refund) => (
        <p key={refund.id}>
          {formatMinorUnits(BigInt(refund.amount_minor_units), business.currency, business.locale)}{" "}
          · {refund.reason} · {refund.actor} ·{" "}
          {refund.recorded_at && new Date(refund.recorded_at).toLocaleString(business.locale)}
          {refund.needs_review ? " · por revisar" : ""}
        </p>
      ))}
    </div>
  );
}

function RefundForm({
  ctx,
  receipt,
  cash,
}: {
  ctx: SalesContext;
  receipt: Receipt;
  cash: CashRegister;
}) {
  const { business, isOnline, working, perform, record, fail, confirm } = ctx;
  const [refundItemId, setRefundItemId] = useState("");
  const [refundQuantity, setRefundQuantity] = useState("1");
  const [refundReason, setRefundReason] = useState("");

  function submitRefund(event: FormEvent) {
    event.preventDefault();
    if (!ctx.requirePedidosEnabled()) return;
    const item = receipt.items.find((line) => line.id === refundItemId);
    const quantity = item?.sale_mode === "quantity" ? Number(refundQuantity) : undefined;
    if (quantity !== undefined && !(Number.isSafeInteger(quantity) && quantity >= 1))
      return fail("Indica una cantidad válida.");
    const refunded = (receipt.refunds ?? []).reduce(
      (sum, refund) => sum + BigInt(refund.amount_minor_units),
      ZERO,
    );
    const amount = !item
      ? BigInt(receipt.payment.total_minor_units) - refunded
      : quantity === undefined
        ? BigInt(item.line_total_minor_units)
        : BigInt(item.unit_price_minor_units!) * BigInt(quantity);
    if (amount <= ZERO) return fail("Este cobro ya se reembolsó por completo.");
    void perform(async () => {
      const done = await record("refund.create", {
        payment_id: receipt.payment.id,
        cash_register_id: cash.id,
        account_item_id: item?.id,
        quantity,
        amount: Number(amount),
        reason: refundReason.trim(),
      });
      if (!done) return;
      confirm("Reembolso registrado.");
      setRefundReason("");
      setRefundItemId("");
    });
  }
  return (
    <form onSubmit={(event) => submitRefund(event)}>
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="refund-item">Qué se devuelve</FieldLabel>
          <select
            id="refund-item"
            value={refundItemId}
            onChange={(event) => setRefundItemId(event.target.value)}
          >
            <option value="">Cobro total pendiente de devolución</option>
            {business.refund_mode === "total_and_items" &&
              receipt.items.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.product_name}
                  {item.sale_mode === "amount"
                    ? " · línea completa"
                    : item.quantity
                      ? ` · hasta ${item.quantity}`
                      : ""}
                </option>
              ))}
          </select>
        </Field>
        {refundItemId &&
          receipt.items.find((item) => item.id === refundItemId)?.sale_mode === "quantity" && (
            <Field>
              <FieldLabel htmlFor="refund-quantity">Cantidad</FieldLabel>
              <Input
                id="refund-quantity"
                type="number"
                min="1"
                max={receipt.items.find((item) => item.id === refundItemId)?.quantity ?? 1}
                value={refundQuantity}
                onChange={(event) => setRefundQuantity(event.target.value)}
              />
            </Field>
          )}
        <Field>
          <FieldLabel htmlFor="refund-reason">Motivo del reembolso</FieldLabel>
          <Input
            id="refund-reason"
            value={refundReason}
            onChange={(event) => setRefundReason(event.target.value)}
            maxLength={500}
            required
          />
        </Field>
        {!isOnline && (
          <p>Otro celular podría haber reembolsado este cobro. Se comprobará al sincronizar.</p>
        )}
        <Button type="submit" disabled={working}>
          Reembolsar en efectivo
        </Button>
      </FieldGroup>
    </form>
  );
}

function CorrectionForm({ ctx, receipt }: { ctx: SalesContext; receipt: Receipt }) {
  const { business, decimalSeparator, working, perform, record, fail, confirm } = ctx;
  const [correctionReceived, setCorrectionReceived] = useState("");
  const [correctionReason, setCorrectionReason] = useState("");

  function submitCorrection(event: FormEvent) {
    event.preventDefault();
    if (!ctx.requirePedidosEnabled()) return;
    const received = parseMinorUnits(
      correctionReceived,
      currencyScale(business.currency, business.locale),
      decimalSeparator,
    );
    if (
      received === null ||
      received < BigInt(receipt.payment.total_minor_units) ||
      !correctionReason.trim()
    )
      return fail("El efectivo corregido debe cubrir el total e incluir un motivo.");
    void perform(async () => {
      const done = await record("payment.correct", {
        payment_id: receipt.payment.id,
        received: Number(received),
        reason: correctionReason.trim(),
      });
      if (!done) return;
      confirm("Corrección registrada sin cambiar el efectivo de caja.");
      setCorrectionReceived("");
      setCorrectionReason("");
    });
  }
  return (
    <form onSubmit={(event) => submitCorrection(event)}>
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="correction-received">
            Efectivo recibido correcto ({business.currency})
          </FieldLabel>
          <Input
            id="correction-received"
            inputMode="decimal"
            value={correctionReceived}
            onChange={(event) => setCorrectionReceived(event.target.value)}
            required
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="correction-reason">Motivo de la corrección</FieldLabel>
          <Input
            id="correction-reason"
            value={correctionReason}
            onChange={(event) => setCorrectionReason(event.target.value)}
            maxLength={500}
            required
          />
        </Field>
        <p>La corrección conserva el cobro original y no registra una salida de caja.</p>
        <Button type="submit" variant="outline" disabled={working}>
          Corregir el registro
        </Button>
      </FieldGroup>
    </form>
  );
}

function ItemCancellationForm({ ctx, receipt }: { ctx: SalesContext; receipt: Receipt }) {
  const { business, working, perform, record, fail, confirm } = ctx;
  const [cancelItemId, setCancelItemId] = useState("");
  const [cancelItemReason, setCancelItemReason] = useState("");

  function submitItemCancellation(event: FormEvent) {
    event.preventDefault();
    if (!ctx.requirePedidosEnabled() || !cancelItemId) return;
    if (!itemFullyRefunded(receipt, cancelItemId))
      return fail("Reembolsa el producto completo antes de cancelarlo.");
    void perform(async () => {
      const done = await record("item.cancel", {
        account_item_id: cancelItemId,
        reason: cancelItemReason.trim(),
      });
      if (!done) return;
      confirm("Producto cancelado.");
      setCancelItemId("");
      setCancelItemReason("");
    });
  }
  return (
    <form onSubmit={(event) => submitItemCancellation(event)}>
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="cancel-paid-item">Cancelar un producto cobrado</FieldLabel>
          <select
            id="cancel-paid-item"
            value={cancelItemId}
            onChange={(event) => setCancelItemId(event.target.value)}
          >
            <option value="">Selecciona un producto</option>
            {receipt.items.map((item) => (
              <option key={item.id} value={item.id}>
                {item.product_name}
              </option>
            ))}
          </select>
        </Field>
        <Field>
          <FieldLabel htmlFor="cancel-paid-reason">Motivo de cancelación</FieldLabel>
          <Input
            id="cancel-paid-reason"
            value={cancelItemReason}
            onChange={(event) => setCancelItemReason(event.target.value)}
            maxLength={500}
            required
          />
        </Field>
        {business.refund_mode === "disabled" && (
          <p>
            No se puede cancelar un producto pagado mientras los reembolsos estén deshabilitados.
          </p>
        )}
        {cancelItemId && (
          <p>
            {itemFullyRefunded(receipt, cancelItemId)
              ? "El producto cuenta con reembolso completo."
              : "Primero registra el reembolso completo permitido del producto."}
          </p>
        )}
        <Button
          type="submit"
          variant="outline"
          disabled={
            working ||
            business.refund_mode === "disabled" ||
            !cancelItemId ||
            !receipt.refundItems?.some((refund) => refund.item_id === cancelItemId)
          }
        >
          Cancelar producto cobrado
        </Button>
      </FieldGroup>
    </form>
  );
}
