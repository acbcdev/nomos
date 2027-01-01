import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { InventoryActions } from "./inventory-actions";
import {
  formatQuantity,
  unitName,
  type InventoryItem,
  type Returnable,
  type Run,
} from "./inventory-model";

type Kind = "loss" | "count" | "return";
const kinds: [Kind, string][] = [
  ["loss", "Merma"],
  ["count", "Conteo físico"],
  ["return", "Devolución"],
];

/** Brings the stock to what is really there: what was lost, what was counted or what came back. */
export function InventoryAdjustments({
  items,
  returnable,
  locale,
  initialItemId = "",
  online,
  working,
  run,
  onAdjust,
  onDone,
}: {
  items: InventoryItem[];
  returnable: Returnable[];
  locale: string;
  initialItemId?: string;
  online: boolean;
  working: boolean;
  run: Run;
  onAdjust: InventoryActions["adjust"];
  onDone: () => void;
}) {
  const [kind, setKind] = useState<Kind>("loss");
  const [itemId, setItemId] = useState(initialItemId);
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("");
  const [lineId, setLineId] = useState("");

  const offered =
    kind === "return"
      ? items.filter(({ productId }) => returnable.some((line) => line.productId === productId))
      : items;
  const item = offered.find(({ id }) => id === itemId);
  const lines = returnable.filter(({ productId }) => productId === item?.productId);
  const difference = item && quantity ? Number(quantity) - item.quantity : 0;
  const offline = kind === "count" && !online;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!item) return;
    const why = reason.trim() || (kind === "count" ? "Conteo físico" : "");
    const saved = await run(async () => {
      if (why.length < 3) return { ok: false, message: "Escribe el motivo." };
      return onAdjust({
        inventory_item_id: item.id,
        type: kind,
        quantity: Number(quantity),
        reason: why,
        ...(kind === "return" && { account_item_id: lineId }),
      });
    });
    if (saved) onDone();
  }

  return (
    <form onSubmit={(event) => void submit(event)}>
      <FieldGroup>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Tipo de ajuste">
          {kinds
            .filter(([id]) => id !== "return" || returnable.length > 0)
            .map(([id, label]) => (
              <Button
                key={id}
                type="button"
                variant={kind === id ? "secondary" : "outline"}
                aria-pressed={kind === id}
                onClick={() => setKind(id)}
              >
                {label}
              </Button>
            ))}
        </div>
        <Field>
          <FieldLabel htmlFor="adjustment-item">Artículo</FieldLabel>
          <select
            id="adjustment-item"
            value={item ? itemId : ""}
            onChange={(event) => {
              setItemId(event.target.value);
              setLineId("");
            }}
            required
          >
            <option value="">Selecciona un artículo</option>
            {offered.map(({ id, name, quantity: held, unit }) => (
              <option key={id} value={id}>
                {name} · hay {formatQuantity(held, unit, locale)}
              </option>
            ))}
          </select>
        </Field>
        {kind === "return" && (
          <Field>
            <FieldLabel htmlFor="adjustment-line">Venta de donde volvió</FieldLabel>
            <select
              id="adjustment-line"
              value={lineId}
              onChange={(event) => setLineId(event.target.value)}
              required
            >
              <option value="">Selecciona la venta</option>
              {lines.map(({ id, label }) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field>
          <FieldLabel htmlFor="adjustment-quantity">
            {kind === "count" ? "Cantidad que hay" : "Cantidad"}
            {item && ` (${unitName(item.unit)})`}
          </FieldLabel>
          <Input
            id="adjustment-quantity"
            type="number"
            min={kind === "count" ? "0" : item?.unit === "unit" ? "1" : "0.000001"}
            max={kind === "return" ? lines.find(({ id }) => id === lineId)?.quantity : undefined}
            step={item?.unit === "unit" ? "1" : "any"}
            value={quantity}
            onChange={(event) => setQuantity(event.target.value)}
            required
          />
        </Field>
        {kind === "count" && item && quantity && (
          <p className="text-[0.8125rem] text-muted-foreground">
            {difference === 0
              ? "Coincide con lo registrado."
              : `${difference > 0 ? "Sobran" : "Faltan"} ${formatQuantity(Math.abs(difference), item.unit, locale)} frente a lo registrado.`}
          </p>
        )}
        <Field>
          <FieldLabel htmlFor="adjustment-reason">
            {kind === "count" ? "Motivo (opcional)" : "Motivo"}
          </FieldLabel>
          <Input
            id="adjustment-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            maxLength={500}
            minLength={3}
            required={kind !== "count"}
          />
        </Field>
        {offline && (
          <p className="text-[0.8125rem] text-warn">El conteo físico necesita conexión.</p>
        )}
        <Button type="submit" disabled={working || offline}>
          Registrar ajuste
        </Button>
      </FieldGroup>
    </form>
  );
}
