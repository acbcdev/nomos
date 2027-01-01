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
import { salesStorage } from "./storage";
import {
  ZERO,
  cachedReceiptKey,
  itemFullyRefunded,
  type AccountPaymentConflict,
  type CashRegister,
  type Receipt,
  type RefundReview,
  type RefundReviewHistory,
  type SalesContext,
} from "./sales-model";

export function SalesReceipt({
  ctx,
  receipt,
  receiptAccountId,
  loadReceipt,
  onLinkAccount,
}: {
  ctx: SalesContext;
  receipt: Receipt;
  receiptAccountId: string;
  loadReceipt: (accountId: string) => Promise<void>;
  onLinkAccount: () => void;
}) {
  const { business } = ctx;

  return (
    <Card className="border-seed">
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
        {receipt.account.name} · Cobrado {new Date(receipt.paidAt).toLocaleString(business.locale)}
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
      <div className="flex flex-wrap gap-2.5">
        {receipt.syncStatus !== "pending" && (
          <Button variant="outline" onClick={() => void loadReceipt(receiptAccountId)}>
            Consultar de nuevo
          </Button>
        )}
        <Button variant="outline" onClick={onLinkAccount}>
          Nueva cuenta vinculada
        </Button>
      </div>
    </Card>
  );
}

export function ReceiptCorrections({
  ctx,
  receipt,
  receiptAccountId,
  cash,
  refundReviews,
  receiptRefundReview,
  accountPaymentConflicts,
  loadReceipt,
}: {
  ctx: SalesContext;
  receipt: Receipt;
  receiptAccountId: string;
  cash: CashRegister | null;
  refundReviews: RefundReview[];
  receiptRefundReview: RefundReviewHistory | undefined;
  accountPaymentConflicts: AccountPaymentConflict[];
  loadReceipt: (accountId: string) => Promise<void>;
}) {
  const receiptProps = { ctx, receipt, receiptAccountId, loadReceipt };
  return (
    <Card>
      <h2>Correcciones y devoluciones</h2>
      <ReceiptHistory
        ctx={ctx}
        receipt={receipt}
        refundReviews={refundReviews}
        receiptRefundReview={receiptRefundReview}
      />
      {cash && ctx.business.refund_mode !== "disabled" && (
        <RefundForm {...receiptProps} accountPaymentConflicts={accountPaymentConflicts} />
      )}
      <CorrectionForm {...receiptProps} />
      <ItemCancellationForm {...receiptProps} />
    </Card>
  );
}

export function ReceiptHistory({
  ctx,
  receipt,
  refundReviews,
  receiptRefundReview,
}: {
  ctx: SalesContext;
  receipt: Receipt;
  refundReviews: RefundReview[];
  receiptRefundReview: RefundReviewHistory | undefined;
}) {
  const { business } = ctx;

  return (
    <>
      {(receipt.refunds?.length ?? 0) > 0 && (
        <div className="grid gap-2.5">
          <p>REEMBOLSOS REGISTRADOS</p>
          {refundReviews.some((review) => review.payment_id === receipt.payment.id) && (
            <p role="status">Reembolsos de más de un celular: requieren revisión humana.</p>
          )}
          {receipt.refunds?.map((refund) => (
            <p key={refund.id}>
              {formatMinorUnits(
                BigInt(refund.amount_minor_units),
                business.currency,
                business.locale,
              )}{" "}
              · {refund.reason} · {refund.actor} ({refund.permission}) · Celular {refund.device_id}{" "}
              · Operado {new Date(refund.recorded_at).toLocaleString(business.locale)} · Recibido{" "}
              {new Date(refund.created_at).toLocaleString(business.locale)}
              {receiptRefundReview?.outcome === "duplicate" &&
              receiptRefundReview.duplicate_refund_id === refund.id
                ? " · Duplicado conciliado, excluido del saldo de caja"
                : ""}
            </p>
          ))}
        </div>
      )}
      {(receipt.corrections?.length ?? 0) > 0 && (
        <div className="grid gap-2.5">
          <p>CORRECCIONES DEL REGISTRO</p>
          {receipt.corrections?.map((correction) => (
            <p key={`${correction.created_at}-${correction.received_minor_units}`}>
              Recibido corregido:{" "}
              {formatMinorUnits(
                BigInt(correction.received_minor_units),
                business.currency,
                business.locale,
              )}{" "}
              · {correction.reason} · {correction.actor} ({correction.permission}) · Celular{" "}
              {correction.device_id} · Operado{" "}
              {new Date(correction.recorded_at).toLocaleString(business.locale)} · Recibido{" "}
              {new Date(correction.created_at).toLocaleString(business.locale)}
            </p>
          ))}
        </div>
      )}
      {(receipt.cancellations?.length ?? 0) > 0 && (
        <div className="grid gap-2.5">
          <p>PRODUCTOS CANCELADOS</p>
          {receipt.cancellations?.map((cancellation) => (
            <p key={cancellation.id ?? cancellation.item_id}>
              {receipt.items.find((item) => item.id === cancellation.item_id)?.product_name} ·{" "}
              {cancellation.reason} · {cancellation.actor} ({cancellation.permission}) · Celular{" "}
              {cancellation.device_id} · Operado{" "}
              {new Date(cancellation.recorded_at).toLocaleString(business.locale)} · Recibido{" "}
              {new Date(cancellation.created_at).toLocaleString(business.locale)}
            </p>
          ))}
        </div>
      )}
    </>
  );
}

export function RefundForm({
  ctx,
  receipt,
  receiptAccountId,
  loadReceipt,
  accountPaymentConflicts,
}: {
  ctx: SalesContext;
  receipt: Receipt;
  receiptAccountId: string;
  loadReceipt: (accountId: string) => Promise<void>;
  accountPaymentConflicts: AccountPaymentConflict[];
}) {
  const {
    client,
    business,
    device,
    actorId,
    authorization,
    isOnline,
    localPerson,
    working,
    perform,
    fail,
    confirm,
    requirePedidosEnabled,
    offlineAllowed,
    countQueuedOperation,
  } = ctx;
  const [refundItemId, setRefundItemId] = useState("");
  const [refundQuantity, setRefundQuantity] = useState("1");
  const [refundReason, setRefundReason] = useState("");

  async function submitRefund(event: FormEvent) {
    event.preventDefault();
    if (!requirePedidosEnabled()) return;
    if (business.refund_mode === "disabled") return;
    if (
      accountPaymentConflicts.some(
        (conflict) => conflict.payment_id === receipt.payment.id && conflict.status === "pending",
      )
    ) {
      fail("Resuelve primero el conflicto de cobro de esta cuenta.");
      return;
    }
    const snapshot = await salesStorage.readSnapshot(business.id);
    const cacheKey = snapshot && cachedReceiptKey(snapshot, receiptAccountId);
    if (!cacheKey || !snapshot) {
      fail("Este celular no tiene una copia local del cobro original.");
      return;
    }
    const operationId = crypto.randomUUID();
    const recordedAt = new Date().toISOString();
    const refundItem = refundItemId ? receipt.items.find((item) => item.id === refundItemId) : null;
    const quantity = refundItem?.sale_mode === "quantity" ? Number(refundQuantity) : null;
    if (
      refundItem?.sale_mode === "quantity" &&
      (!Number.isSafeInteger(quantity) || quantity! < 1)
    ) {
      fail("Indica una cantidad válida.");
      return;
    }
    await perform(async () => {
      fail("");
      if (!isOnline) {
        if (!offlineAllowed() || !localPerson?.permissions["cash.collect"]) {
          fail("Este celular no tiene permiso vigente para reembolsar.");
          return;
        }
        await salesStorage.enqueue({
          operationId,
          businessId: business.id,
          deviceId: device,
          authorizationId: authorization?.authorizationId,
          actorId,
          kind: "refund",
          payload: {
            localAccountId: cacheKey,
            serverAccountId: receipt.account.id,
            paymentId: receipt.payment.id,
            localItemId: refundItem?.id ?? null,
            serverItemId: refundItem?.id ?? null,
            quantity,
            reason: refundReason.trim(),
          },
          createdAt: recordedAt,
          status: "pending",
        });
        countQueuedOperation();
        confirm(
          "Reembolso guardado localmente. Puede que otro celular ya haya reembolsado el cobro; se comprobará al sincronizar.",
        );
        setRefundReason("");
        setRefundItemId("");
        return;
      }
      const paymentId =
        snapshot.paymentIds?.[cacheKey] ??
        (receipt.payment.id === cacheKey ? undefined : receipt.payment.id);
      if (!paymentId) {
        fail("El cobro original aún no está sincronizado; sincroniza antes de reembolsar.");
        return;
      }
      const serverItemId = refundItem
        ? (Object.values(snapshot.items)
            .flat()
            .find((item) => item.id === refundItem.id || item.serverId === refundItem.id)
            ?.serverId ?? refundItem.id)
        : null;
      const { error } = await client.rpc("create_business_refund", {
        p_operation_id: operationId,
        p_business_id: business.id,
        p_device_id: device,
        p_actor_id: actorId,
        p_payment_id: paymentId,
        p_item_id: serverItemId,
        p_quantity: quantity,
        p_reason: refundReason.trim(),
        p_recorded_at: recordedAt,
      });
      if (error) fail(error.message);
      else {
        confirm("Reembolso registrado en la caja abierta y vinculado al cobro original.");
        setRefundReason("");
        setRefundItemId("");
        await loadReceipt(receiptAccountId);
      }
    });
  }
  return (
    <form onSubmit={(event) => void submitRefund(event)}>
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
          <p>
            El cobro está guardado en este celular; otro celular podría haberlo reembolsado. Se
            comprobará al sincronizar.
          </p>
        )}
        <Button
          type="submit"
          disabled={
            working ||
            (receipt.syncStatus === "pending" && isOnline) ||
            accountPaymentConflicts.some(
              (conflict) =>
                conflict.payment_id === receipt.payment.id && conflict.status === "pending",
            )
          }
        >
          Reembolsar en efectivo
        </Button>
      </FieldGroup>
    </form>
  );
}

export function CorrectionForm({
  ctx,
  receipt,
  receiptAccountId,
  loadReceipt,
}: {
  ctx: SalesContext;
  receipt: Receipt;
  receiptAccountId: string;
  loadReceipt: (accountId: string) => Promise<void>;
}) {
  const {
    client,
    business,
    device,
    actorId,
    authorization,
    isOnline,
    localPerson,
    decimalSeparator,
    working,
    perform,
    fail,
    confirm,
    requirePedidosEnabled,
    offlineAllowed,
    countQueuedOperation,
  } = ctx;
  const [correctionReceived, setCorrectionReceived] = useState("");
  const [correctionReason, setCorrectionReason] = useState("");

  async function submitCorrection(event: FormEvent) {
    event.preventDefault();
    if (!requirePedidosEnabled()) return;
    if (!receipt) return;
    const snapshot = await salesStorage.readSnapshot(business.id);
    const cacheKey = snapshot && cachedReceiptKey(snapshot, receiptAccountId);
    if (!cacheKey || !snapshot) {
      fail("Este celular no tiene una copia local del cobro original.");
      return;
    }
    const receivedMinor = parseMinorUnits(
      correctionReceived,
      currencyScale(business.currency, business.locale),
      decimalSeparator,
    );
    if (
      receivedMinor === null ||
      receivedMinor < BigInt(receipt.payment.total_minor_units) ||
      !correctionReason.trim()
    ) {
      fail("El efectivo corregido debe cubrir el total e incluir un motivo.");
      return;
    }
    const operationId = crypto.randomUUID();
    const recordedAt = new Date().toISOString();
    await perform(async () => {
      fail("");
      if (!isOnline) {
        if (!offlineAllowed() || !localPerson?.permissions["cash.collect"]) {
          fail("Este celular no tiene permiso vigente para corregir cobros.");
          return;
        }
        await salesStorage.enqueue({
          operationId,
          businessId: business.id,
          deviceId: device,
          authorizationId: authorization?.authorizationId,
          actorId,
          kind: "correction",
          payload: {
            localAccountId: cacheKey,
            received: receivedMinor.toString(),
            reason: correctionReason.trim(),
          },
          createdAt: recordedAt,
          status: "pending",
        });
        countQueuedOperation();
        confirm(
          "Corrección guardada localmente sin registrar salida de efectivo. Se comprobará al sincronizar.",
        );
      } else {
        const paymentId = snapshot.paymentIds?.[cacheKey] ?? receipt.payment.id;
        const { error } = await client.rpc("correct_business_payment", {
          p_operation_id: operationId,
          p_business_id: business.id,
          p_device_id: device,
          p_actor_id: actorId,
          p_payment_id: paymentId,
          p_received: receivedMinor.toString(),
          p_reason: correctionReason.trim(),
          p_recorded_at: recordedAt,
        });
        if (error) fail(error.message);
        else {
          confirm("Corrección registrada sin cambiar el efectivo de caja.");
          await loadReceipt(receiptAccountId);
        }
      }
      setCorrectionReceived("");
      setCorrectionReason("");
    });
  }
  return (
    <form onSubmit={(event) => void submitCorrection(event)}>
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
        <Button
          type="submit"
          variant="outline"
          disabled={working || (receipt.syncStatus === "pending" && isOnline)}
        >
          Corregir el registro
        </Button>
      </FieldGroup>
    </form>
  );
}

export function ItemCancellationForm({
  ctx,
  receipt,
  receiptAccountId,
  loadReceipt,
}: {
  ctx: SalesContext;
  receipt: Receipt;
  receiptAccountId: string;
  loadReceipt: (accountId: string) => Promise<void>;
}) {
  const {
    client,
    business,
    device,
    actorId,
    authorization,
    isOnline,
    localPerson,
    working,
    perform,
    fail,
    confirm,
    requirePedidosEnabled,
    offlineAllowed,
    countQueuedOperation,
  } = ctx;
  const [cancelItemId, setCancelItemId] = useState("");
  const [cancelItemReason, setCancelItemReason] = useState("");

  async function submitItemCancellation(event: FormEvent) {
    event.preventDefault();
    if (!requirePedidosEnabled()) return;
    if (!receipt || !cancelItemId) return;
    const item = receipt.items.find((line) => line.id === cancelItemId);
    if (!item) {
      fail("Selecciona el producto pagado que se va a cancelar.");
      return;
    }
    const refunded = (receipt.refundItems ?? [])
      .filter((refund) => refund.item_id === item.id)
      .reduce((sum, refund) => sum + BigInt(refund.amount_minor_units), ZERO);
    if (business.refund_mode === "disabled") {
      fail(
        "Los reembolsos están deshabilitados. Pide a una persona autorizada que habilite la opción antes de cancelar el producto.",
      );
      return;
    }
    if (refunded < BigInt(item.line_total_minor_units)) {
      fail("Reembolsa el producto completo según la configuración antes de cancelarlo.");
      return;
    }
    const snapshot = await salesStorage.readSnapshot(business.id);
    const cacheKey = snapshot && cachedReceiptKey(snapshot, receiptAccountId);
    if (!cacheKey || !snapshot) {
      fail("Este celular no tiene una copia local del cobro original.");
      return;
    }
    const operationId = crypto.randomUUID();
    const recordedAt = new Date().toISOString();
    await perform(async () => {
      fail("");
      if (!isOnline) {
        if (!offlineAllowed() || !localPerson?.permissions["cash.collect"]) {
          fail("Este celular no tiene permiso vigente para cancelar productos cobrados.");
          return;
        }
        await salesStorage.enqueue({
          operationId,
          businessId: business.id,
          deviceId: device,
          authorizationId: authorization?.authorizationId,
          actorId,
          kind: "cancel_item",
          payload: {
            localAccountId: cacheKey,
            localItemId: item.id,
            reason: cancelItemReason.trim(),
          },
          createdAt: recordedAt,
          status: "pending",
        });
        countQueuedOperation();
        confirm(
          "Cancelación guardada localmente y vinculada al reembolso. Se comprobará al sincronizar.",
        );
      } else {
        const serverItemId =
          Object.values(snapshot.items)
            .flat()
            .find((candidate) => candidate.id === item.id || candidate.serverId === item.id)
            ?.serverId ?? item.id;
        const { error } = await client.rpc("cancel_paid_business_item", {
          p_operation_id: operationId,
          p_business_id: business.id,
          p_device_id: device,
          p_actor_id: actorId,
          p_item_id: serverItemId,
          p_reason: cancelItemReason.trim(),
          p_recorded_at: recordedAt,
        });
        if (error) fail(error.message);
        else {
          confirm("Producto cancelado con vínculo al reembolso.");
          await loadReceipt(receiptAccountId);
        }
      }
      setCancelItemId("");
      setCancelItemReason("");
    });
  }
  return (
    <form onSubmit={(event) => void submitItemCancellation(event)}>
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
            receipt.syncStatus === "pending" ||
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
