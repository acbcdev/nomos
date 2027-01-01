import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { units, type AdministrationSection, type Product, type Unit } from "./inventory-model";

export function InventoryCatalog({
  client,
  business,
  products,
  feedback,
  onSaved,
}: AdministrationSection & { products: Product[] }) {
  const [itemKind, setItemKind] = useState<"ingredient" | "product">("ingredient"),
    [name, setName] = useState(""),
    [baseUnit, setBaseUnit] = useState<Unit>("g");

  async function createItem(event: FormEvent) {
    event.preventDefault();
    await feedback.perform(async () => {
      const product = products.find((entry) => entry.id === name);
      const result = await client.rpc("create_business_inventory_item", {
        p_business_id: business.id,
        p_name: itemKind === "product" ? (product?.name ?? "") : name.trim(),
        p_item_kind: itemKind,
        p_base_unit: itemKind === "product" ? "unit" : baseUnit,
        p_product_id: product?.id ?? null,
      });
      if (result.error) throw result.error;
      setName("");
      feedback.confirm(
        "Artículo incorporado a Inventario. Su catálogo sigue sin control de existencias hasta configurarlo aquí.",
      );
      await onSaved();
    });
  }

  return (
    <Card
      className="scroll-mt-24 focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-ring"
      id="catalogo-inventario"
      tabIndex={-1}
    >
      <h2>Catálogo con control de existencias</h2>
      <p>
        El catálogo de ventas no pasa a ser controlado por crear un producto. Selecciona qué
        artículos quieres controlar.
      </p>
      <form onSubmit={(event) => void createItem(event)}>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="inventory-kind">Tipo</FieldLabel>
            <select
              id="inventory-kind"
              value={itemKind}
              onChange={(event) => {
                setItemKind(event.target.value as "ingredient" | "product");
                setName("");
                if (event.target.value === "product") setBaseUnit("unit");
              }}
            >
              <option value="ingredient">Ingrediente</option>
              <option value="product">Producto terminado existente</option>
            </select>
          </Field>
          {itemKind === "ingredient" ? (
            <>
              <Field>
                <FieldLabel htmlFor="inventory-name">Nombre del ingrediente</FieldLabel>
                <Input
                  id="inventory-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  maxLength={120}
                  required
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="inventory-base-unit">Unidad base</FieldLabel>
                <select
                  id="inventory-base-unit"
                  value={baseUnit}
                  onChange={(event) => setBaseUnit(event.target.value as Unit)}
                >
                  {units.map((unit) => (
                    <option key={unit}>{unit}</option>
                  ))}
                </select>
              </Field>
            </>
          ) : (
            <>
              <Field>
                <FieldLabel htmlFor="inventory-name">Producto terminado</FieldLabel>
                <select
                  id="inventory-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  required
                >
                  <option value="">Selecciona del catálogo</option>
                  {products.map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.name}
                    </option>
                  ))}
                </select>
              </Field>
              <p>
                Las existencias controladas se cuentan en unidades. Los productos vendidos por
                importe permanecen sin control.
              </p>
            </>
          )}
          <Button type="submit" disabled={feedback.working}>
            Añadir a Inventario
          </Button>
        </FieldGroup>
      </form>
    </Card>
  );
}
