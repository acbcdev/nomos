import { useState, type FormEvent } from "react";
import { currencyScale, decimalSeparator, parseMinorUnits } from "@/business/money";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { InventoryActions } from "./inventory-actions";
import {
  formatQuantity,
  unitName,
  unitsFor,
  type InventoryItem,
  type Run,
} from "./inventory-model";
import { convertQuantity, type InventoryUnit } from "./units";

/** Records what arrived. A purchase starts from the package this item came in last time. */
export function InventoryEntry({
  items,
  locale,
  currency,
  initialItemId = "",
  working,
  run,
  onRecord,
  onDone,
}: {
  items: InventoryItem[];
  locale: string;
  currency: string;
  initialItemId?: string;
  working: boolean;
  run: Run;
  onRecord: InventoryActions["recordEntry"];
  onDone: () => void;
}) {
  const find = (id: string) => items.find((item) => item.id === id);
  const initial = find(initialItemId);
  const [itemId, setItemId] = useState(initialItemId);
  const [type, setType] = useState<"purchase" | "entry">("purchase");
  const [packages, setPackages] = useState("1");
  const [content, setContent] = useState(String(initial?.lastPackage ?? ""));
  const [unit, setUnit] = useState<InventoryUnit>(initial?.unit ?? "unit");
  const [cost, setCost] = useState("");
  const [error, setError] = useState("");

  const item = find(itemId);
  const purchase = type === "purchase";
  const inUnit = item ? Number(convertQuantity(content, unit, item.unit) ?? 0) : 0;
  const total = inUnit * (purchase ? Number(packages) || 0 : 1);

  function selectItem(id: string) {
    const next = find(id);
    setItemId(id);
    setUnit(next?.unit ?? "unit");
    setContent(purchase ? String(next?.lastPackage ?? "") : "");
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!item) return;
    const minor = cost
      ? parseMinorUnits(cost, currencyScale(currency, locale), decimalSeparator(locale))
      : null;
    if (cost && minor === null)
      return setError("Escribe el costo solo con números, sin puntos de miles.");
    if (!total) return setError("Revisa la cantidad.");
    setError("");
    const saved = await run(() =>
      onRecord({
        inventory_item_id: item.id,
        type,
        unit,
        ...(purchase
          ? { package_quantity: Number(packages), package_content: Number(content) }
          : { quantity: Number(content) }),
        ...(purchase && minor !== null && { cost: Number(minor) }),
      }),
    );
    if (saved) onDone();
  }

  return (
    <form onSubmit={(event) => void submit(event)}>
      <FieldGroup>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Tipo de entrada">
          {(
            [
              ["purchase", "Compra"],
              ["entry", "Otra entrada"],
            ] as const
          ).map(([id, label]) => (
            <Button
              key={id}
              type="button"
              variant={type === id ? "secondary" : "outline"}
              aria-pressed={type === id}
              onClick={() => setType(id)}
            >
              {label}
            </Button>
          ))}
        </div>
        <Field>
          <FieldLabel htmlFor="entry-item">Artículo</FieldLabel>
          <select
            id="entry-item"
            value={itemId}
            onChange={(event) => selectItem(event.target.value)}
            required
          >
            <option value="">Selecciona un artículo</option>
            {items.map(({ id, name, quantity, unit: counted }) => (
              <option key={id} value={id}>
                {name} · hay {formatQuantity(quantity, counted, locale)}
              </option>
            ))}
          </select>
        </Field>
        {purchase && (
          <Field>
            <FieldLabel htmlFor="entry-packages">Paquetes</FieldLabel>
            <Input
              id="entry-packages"
              type="number"
              min="1"
              step="1"
              value={packages}
              onChange={(event) => setPackages(event.target.value)}
              required
            />
          </Field>
        )}
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
          <Field>
            <FieldLabel htmlFor="entry-content">
              {purchase ? "Contenido de cada paquete" : "Cantidad recibida"}
            </FieldLabel>
            <Input
              id="entry-content"
              type="number"
              min="0.000001"
              step="any"
              value={content}
              onChange={(event) => setContent(event.target.value)}
              required
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="entry-unit">Unidad</FieldLabel>
            <select
              id="entry-unit"
              value={unit}
              onChange={(event) => setUnit(event.target.value as InventoryUnit)}
            >
              {unitsFor(item).map((id) => (
                <option key={id} value={id}>
                  {unitName(id)}
                </option>
              ))}
            </select>
          </Field>
        </div>
        {purchase && (
          <Field>
            <FieldLabel htmlFor="entry-cost">Costo total (opcional)</FieldLabel>
            <Input
              id="entry-cost"
              inputMode="decimal"
              autoComplete="off"
              value={cost}
              onChange={(event) => setCost(event.target.value)}
            />
          </Field>
        )}
        {item && total > 0 && (
          <p className="text-[0.8125rem] text-muted-foreground">
            Entran {formatQuantity(total, item.unit, locale)}. Quedarán{" "}
            {formatQuantity(item.quantity + total, item.unit, locale)}.
          </p>
        )}
        {error && (
          <p role="alert" className="text-[0.8125rem] text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" disabled={working}>
          Guardar entrada
        </Button>
      </FieldGroup>
    </form>
  );
}
