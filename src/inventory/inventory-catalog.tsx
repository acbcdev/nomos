import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { InventoryActions } from "./inventory-actions";
import { allUnits, unitName, type Run } from "./inventory-model";
import type { InventoryUnit } from "./units";

/** Starts keeping the stock of an ingredient, or of a product that is sold as it comes. */
export function InventoryCatalog({
  uncontrolled,
  disabled,
  run,
  onAdd,
}: {
  uncontrolled: { id: string; name: string }[];
  disabled: boolean;
  run: Run;
  onAdd: InventoryActions["addItem"];
}) {
  const [kind, setKind] = useState<"ingredient" | "product">("ingredient");
  const [name, setName] = useState("");
  const [unit, setUnit] = useState<InventoryUnit>("g");
  const [productId, setProductId] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    const product = uncontrolled.find(({ id }) => id === productId);
    const saved = await run(async () => {
      if (kind === "ingredient") return onAdd({ name: name.trim(), kind, unit });
      if (!product) return { ok: false, message: "Selecciona un producto." };
      return onAdd({ name: product.name, kind, unit: "unit", product_id: product.id });
    });
    if (!saved) return;
    setName("");
    setProductId("");
  }

  return (
    <Card id="catalogo-inventario" className="scroll-mt-24">
      <h2>Añadir artículo</h2>
      <p>Solo se controlan las existencias de lo que añadas aquí.</p>
      <form onSubmit={(event) => void submit(event)}>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="inventory-kind">Tipo</FieldLabel>
            <select
              id="inventory-kind"
              value={kind}
              onChange={(event) => setKind(event.target.value as typeof kind)}
            >
              <option value="ingredient">Ingrediente</option>
              <option value="product">Producto del catálogo</option>
            </select>
          </Field>
          {kind === "ingredient" ? (
            <>
              <Field>
                <FieldLabel htmlFor="inventory-name">Nombre del ingrediente</FieldLabel>
                <Input
                  id="inventory-name"
                  autoComplete="off"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  maxLength={120}
                  required
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="inventory-unit">Unidad en que se cuenta</FieldLabel>
                <select
                  id="inventory-unit"
                  value={unit}
                  onChange={(event) => setUnit(event.target.value as InventoryUnit)}
                >
                  {allUnits.map((id) => (
                    <option key={id} value={id}>
                      {unitName(id)}
                    </option>
                  ))}
                </select>
              </Field>
            </>
          ) : (
            <Field>
              <FieldLabel htmlFor="inventory-product">Producto</FieldLabel>
              <select
                id="inventory-product"
                value={productId}
                onChange={(event) => setProductId(event.target.value)}
                required
              >
                <option value="">Selecciona un producto</option>
                {uncontrolled.map(({ id, name: label }) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Button type="submit" disabled={disabled}>
            Añadir a Inventario
          </Button>
        </FieldGroup>
      </form>
    </Card>
  );
}
