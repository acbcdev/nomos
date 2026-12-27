import { useImperativeHandle, useRef, useState } from "react";
import type { FormEvent, Ref } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { BackendClient } from "@/business/business-types";
import type { LocalDeviceAuthorization } from "@/devices/local-auth";
import type {
  Business,
  Feedback,
  InventoryAdjustment,
  InventoryItem,
  ReturnableItem,
} from "./inventory-types";

type AdjustmentKind = "loss" | "return" | "surplus";
export type AdjustmentHandle = { open: (itemId?: string) => void };

function adjustmentNotice(kind: AdjustmentKind) {
  if (kind === "loss") return "Merma registrada. Las reservas y ventas no se cambiaron.";
  if (kind === "return")
    return "Devolución física registrada. No se generó un reembolso ni se repusieron ingredientes.";
  return "Sobrante físico conciliado con el cupo de este celular y las existencias.";
}

function adjustmentLabel(kind: string) {
  if (kind === "loss") return "Merma";
  if (kind === "return") return "Devolución física";
  return "Sobrante físico";
}

function AdjustmentHistory({ adjustments }: { adjustments: InventoryAdjustment[] }) {
  return adjustments.map((adjustment) => (
    <article className="member-card" key={adjustment.operation_id}>
      <strong>
        {adjustmentLabel(adjustment.kind)} · {adjustment.item_name} · {adjustment.quantity}
      </strong>
      <p>
        {adjustment.reason} · {new Date(adjustment.created_at).toLocaleString()}
      </p>
    </article>
  ));
}

export function InventoryAdjustments({
  ref,
  client,
  business,
  items,
  adjustments,
  returnableItems,
  authorization,
  actor,
  feedback,
  initialItemId,
  onRecorded,
}: {
  ref?: Ref<AdjustmentHandle>;
  client: BackendClient;
  business: Business;
  items: InventoryItem[];
  adjustments: InventoryAdjustment[];
  returnableItems: ReturnableItem[];
  authorization: LocalDeviceAuthorization | null;
  actor: string | null;
  feedback: Feedback;
  initialItemId?: string;
  onRecorded: () => Promise<void>;
}) {
  const section = useRef<HTMLElement>(null);
  const [itemId, setItemId] = useState(initialItemId ?? ""),
    [kind, setKind] = useState<AdjustmentKind>("loss"),
    [quantity, setQuantity] = useState(""),
    [reason, setReason] = useState(""),
    [returnedItemId, setReturnedItemId] = useState("");
  const selected = items.find((item) => item.id === itemId);

  useImperativeHandle(ref, () => ({
    open(id?: string) {
      if (id) {
        setItemId(id);
        setKind("loss");
      }
      section.current?.focus({ preventScroll: true });
      section.current?.scrollIntoView({ block: "start" });
    },
  }));

  async function recordAdjustment(event: FormEvent) {
    event.preventDefault();
    if (!authorization || !actor || !itemId) return;
    await feedback.perform(async () => {
      const result = await client.rpc("record_business_inventory_adjustment", {
        p_operation_id: crypto.randomUUID(),
        p_business_id: business.id,
        p_device_id: authorization.deviceId,
        p_actor_id: actor,
        p_item_id: itemId,
        p_kind: kind,
        p_quantity: Number(quantity),
        p_reason: reason.trim(),
        p_returned_item_id: kind === "return" ? returnedItemId : null,
      });
      if (result.error) throw result.error;
      setQuantity("");
      setReason("");
      feedback.confirm(adjustmentNotice(kind));
      await onRecorded();
    });
  }

  return (
    <section
      className="business-card"
      id="ajustar-inventario"
      ref={section}
      tabIndex={-1}
      aria-labelledby="inventory-adjustments-title"
    >
      <h2 id="inventory-adjustments-title">Mermas, sobrantes y devoluciones físicas</h2>
      <p>
        Registra cada diferencia física con su motivo. Las mermas descuentan cupo disponible; los
        sobrantes aumentan existencias y el cupo de este celular; las devoluciones reponen solo
        productos entregados.
      </p>
      <form onSubmit={(event) => void recordAdjustment(event)}>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="adjustment-kind">Tipo de ajuste</FieldLabel>
            <select
              id="adjustment-kind"
              value={kind}
              onChange={(event) => setKind(event.target.value as AdjustmentKind)}
            >
              <option value="loss">Merma</option>
              <option value="surplus">Sobrante físico contado</option>
              <option value="return">Devolución física de producto terminado</option>
            </select>
          </Field>
          <Field>
            <FieldLabel htmlFor="adjustment-item">Artículo</FieldLabel>
            <select
              id="adjustment-item"
              value={itemId}
              onChange={(event) => setItemId(event.target.value)}
              required
            >
              <option value="">Selecciona un artículo</option>
              {items
                .filter((item) => kind !== "return" || item.item_kind === "product")
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} · {item.base_unit}
                  </option>
                ))}
            </select>
          </Field>
          {kind === "return" && (
            <Field>
              <FieldLabel htmlFor="returned-sale-item">
                Producto entregado que volvió físicamente
              </FieldLabel>
              <select
                id="returned-sale-item"
                value={returnedItemId}
                onChange={(event) => setReturnedItemId(event.target.value)}
                required
              >
                <option value="">Selecciona la venta</option>
                {returnableItems
                  .filter((row) => row.product_id === selected?.product_id)
                  .map((row) => (
                    <option key={row.item_id} value={row.item_id}>
                      {row.item_name} · {row.delivered_quantity - row.returned_quantity} sin reponer
                    </option>
                  ))}
              </select>
            </Field>
          )}
          <Field>
            <FieldLabel htmlFor="adjustment-quantity">
              Cantidad
              {itemId ? ` (${selected?.base_unit})` : ""}
            </FieldLabel>
            <Input
              id="adjustment-quantity"
              type="number"
              min="0.000001"
              step="any"
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
              required
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="adjustment-reason">Motivo</FieldLabel>
            <Input
              id="adjustment-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={500}
              minLength={3}
              required
            />
          </Field>
          <Button
            type="submit"
            disabled={feedback.working || !feedback.online || !authorization || !actor}
          >
            Registrar ajuste
          </Button>
        </FieldGroup>
      </form>
      <AdjustmentHistory adjustments={adjustments} />
    </section>
  );
}

export function ReactivationCount({
  client,
  business,
  items,
  feedback,
}: {
  client: BackendClient;
  business: Business;
  items: InventoryItem[];
  feedback: Feedback;
}) {
  const [counts, setCounts] = useState<Record<string, string>>({});

  async function saveReactivationCounts(event: FormEvent) {
    event.preventDefault();
    await feedback.perform(async () => {
      for (const item of items) {
        const value = counts[item.id];
        if (
          value === undefined ||
          value.trim() === "" ||
          !Number.isFinite(Number(value)) ||
          Number(value) < 0
        )
          throw new Error(`Escribe el conteo físico de ${item.name}.`);
        const result = await client.rpc("record_business_inventory_reactivation_count", {
          p_business_id: business.id,
          p_item_id: item.id,
          p_quantity: Number(value),
        });
        if (result.error) throw result.error;
      }
      feedback.confirm(
        "Conteos físicos guardados. Activa Inventario en Configuración; no se descontarán ventas del período desactivado.",
      );
    });
  }

  if (!items.length) return null;
  return (
    <section className="business-card">
      <h2>Conteo físico para reactivar</h2>
      <p>
        Cuenta lo que existe hoy. Al activar Inventario, esos conteos fijarán el saldo inicial; las
        ventas anteriores no se descontarán otra vez.
      </p>
      <form onSubmit={(event) => void saveReactivationCounts(event)}>
        <FieldGroup>
          {items
            .filter((item) => item.active)
            .map((item) => (
              <Field key={item.id}>
                <FieldLabel htmlFor={`reactivation-count-${item.id}`}>
                  {item.name} · saldo histórico {item.quantity_on_hand} {item.base_unit}
                </FieldLabel>
                <Input
                  id={`reactivation-count-${item.id}`}
                  type="number"
                  min="0"
                  step={item.base_unit === "unit" ? "1" : "0.000001"}
                  value={counts[item.id] ?? ""}
                  onChange={(event) =>
                    setCounts((current) => ({ ...current, [item.id]: event.target.value }))
                  }
                  required
                />
              </Field>
            ))}
          <Button type="submit" disabled={feedback.working || !feedback.online}>
            Guardar conteos físicos
          </Button>
        </FieldGroup>
      </form>
    </section>
  );
}
