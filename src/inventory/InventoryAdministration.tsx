import { useState } from "react";
import type { FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { BackendClient } from "@/business/business-types";
import {
  units,
  type Business,
  type DeviceAllocation,
  type ExpenseInventoryLink,
  type ExpenseOption,
  type Feedback,
  type InventoryItem,
  type InventoryMovement,
  type InventoryRecipe,
  type Product,
  type ProductRecipeLink,
  type Unit,
} from "./inventory-types";

type Section = { client: BackendClient; business: Business; feedback: Feedback };
type Reload = { onSaved: () => Promise<void> };

export function InventoryCatalog({
  client,
  business,
  products,
  feedback,
  onSaved,
}: Section & Reload & { products: Product[] }) {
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
    <section className="business-card" id="catalogo-inventario" tabIndex={-1}>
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
              <p className="small-note">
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
    </section>
  );
}

/** Keeps choices already on screen and pins each new product to its linked recipe. */
function pinRecipeSelections(
  current: Record<string, string>,
  products: Product[],
  links: ProductRecipeLink[],
) {
  return Object.fromEntries(
    products
      .filter((product) => product.sale_mode === "quantity")
      .map((product) => [
        product.id,
        current[product.id] ??
          links.find((link) => link.product_id === product.id)?.recipe_id ??
          "",
      ]),
  );
}

export function ProductRecipes({
  client,
  business,
  products,
  recipes,
  links,
  feedback,
  onSaved,
}: Section &
  Reload & { products: Product[]; recipes: InventoryRecipe[]; links: ProductRecipeLink[] }) {
  const [selections, setSelections] = useState(() => pinRecipeSelections({}, products, links));
  const [loaded, setLoaded] = useState(products);
  if (loaded !== products) {
    setLoaded(products);
    setSelections((current) => pinRecipeSelections(current, products, links));
  }
  const quantityProducts = products.filter((product) => product.sale_mode === "quantity");
  const unitRecipes = recipes.filter(
    (recipe) => recipe.yield_quantity !== null && recipe.yield_unit === "unit",
  );

  async function saveProductRecipe(productId: string) {
    if (!feedback.online) return;
    await feedback.perform(async () => {
      const result = await client.rpc("save_business_product_recipe_link", {
        p_business_id: business.id,
        p_product_id: productId,
        p_recipe_id: selections[productId] || null,
      });
      if (result.error) throw result.error;
      feedback.confirm(
        "Vínculo de receta guardado. Los próximos pedidos conservarán esta versión al sincronizarse.",
      );
      await onSaved();
    });
  }

  if (!quantityProducts.length) return null;
  return (
    <section className="business-card">
      <h2>Recetas para productos preparados</h2>
      <p>
        Vincula una receta guardada con un producto vendido por cantidad. La receta debe tener un
        rendimiento en unidades e ingredientes vinculados con equivalencias compatibles; los precios
        son opcionales.
      </p>
      {quantityProducts.map((product) => {
        const link = links.find((entry) => entry.product_id === product.id);
        return (
          <article className="member-card" key={product.id}>
            <strong>
              {product.name}
              {link ? ` · ${link.recipe_name} v${link.recipe_version}` : " · sin receta vinculada"}
            </strong>
            <Field>
              <FieldLabel htmlFor={`recipe-link-${product.id}`}>
                Receta para {product.name}
              </FieldLabel>
              <select
                id={`recipe-link-${product.id}`}
                value={selections[product.id] ?? link?.recipe_id ?? ""}
                onChange={(event) =>
                  setSelections((current) => ({ ...current, [product.id]: event.target.value }))
                }
              >
                <option value="">Sin consumo de receta</option>
                {unitRecipes.map((recipe) => (
                  <option key={recipe.id} value={recipe.id}>
                    {recipe.name} · {recipe.yield_quantity} unit · v{recipe.version}
                  </option>
                ))}
              </select>
            </Field>
            <Button
              type="button"
              variant="outline"
              disabled={feedback.working || !feedback.online}
              onClick={() => void saveProductRecipe(product.id)}
            >
              Guardar vínculo
            </Button>
          </article>
        );
      })}
    </section>
  );
}

type AllocationValues = Record<string, Record<string, string>>;

/** Shows the backend's assigned quantity for every device after each load. */
function withAssignedQuantities(previous: AllocationValues, allocations: DeviceAllocation[]) {
  return Object.fromEntries(
    allocations.map((row) => [
      row.item_id,
      { ...(previous[row.item_id] ?? {}), [row.device_id]: String(row.assigned_quantity) },
    ]),
  );
}

function ItemAllocations({
  item,
  rows,
  values,
  feedback,
  onChange,
  onSave,
}: {
  item: InventoryItem;
  rows: DeviceAllocation[];
  values: Record<string, string> | undefined;
  feedback: Feedback;
  onChange: (deviceId: string, value: string) => void;
  onSave: (equal: boolean) => void;
}) {
  const disabled = feedback.working || !feedback.online;
  return (
    <article className="member-card">
      <strong>
        {item.name} · saldo físico {item.quantity_on_hand} {item.base_unit}
      </strong>
      {rows.length ? (
        <>
          <FieldGroup>
            {rows.map((row) => (
              <Field key={row.device_id}>
                <FieldLabel htmlFor={`allocation-${item.id}-${row.device_id}`}>
                  {row.device_name} · usadas {row.used_quantity}, reservadas {row.reserved_quantity}
                  , disponibles {row.available_quantity}
                </FieldLabel>
                <Input
                  id={`allocation-${item.id}-${row.device_id}`}
                  type="number"
                  min={row.used_quantity + row.reserved_quantity}
                  step={item.base_unit === "unit" ? "1" : "0.000001"}
                  value={values?.[row.device_id] ?? String(row.assigned_quantity)}
                  onChange={(event) => onChange(row.device_id, event.target.value)}
                />
              </Field>
            ))}
          </FieldGroup>
          <div className="sales-actions">
            <Button
              type="button"
              variant="outline"
              disabled={disabled}
              onClick={() => onSave(true)}
            >
              Repartir por partes iguales
            </Button>
            <Button type="button" disabled={disabled} onClick={() => onSave(false)}>
              Guardar cupos
            </Button>
          </div>
        </>
      ) : (
        <p>No hay celulares autorizados para asignar cupos.</p>
      )}
    </article>
  );
}

export function DeviceAllocations({
  client,
  business,
  items,
  allocations,
  feedback,
  onSaved,
}: Section & Reload & { items: InventoryItem[]; allocations: DeviceAllocation[] }) {
  const [values, setValues] = useState(() => withAssignedQuantities({}, allocations));
  const [loaded, setLoaded] = useState(allocations);
  if (loaded !== allocations) {
    setLoaded(allocations);
    setValues((previous) => withAssignedQuantities(previous, allocations));
  }
  const allocatable = items.filter(
    (item) => item.item_kind === "product" || item.item_kind === "ingredient",
  );

  async function saveAllocations(itemId: string, equal: boolean) {
    if (!feedback.online) return;
    await feedback.perform(async () => {
      const result = equal
        ? await client.rpc("allocate_business_inventory_equally", {
            p_business_id: business.id,
            p_item_id: itemId,
          })
        : await client.rpc("set_business_inventory_device_allocations", {
            p_business_id: business.id,
            p_item_id: itemId,
            p_allocations: allocations
              .filter((row) => row.item_id === itemId)
              .map((row) => ({
                device_id: row.device_id,
                quantity: values[itemId]?.[row.device_id] ?? String(row.assigned_quantity),
              })),
          });
      if (result.error) throw result.error;
      feedback.confirm(
        equal
          ? "Cupo repartido por partes iguales entre los celulares autorizados."
          : "Cupos guardados. Los celulares deben sincronizar antes de otro cambio.",
      );
      await onSaved();
    });
  }

  if (!allocatable.length) return null;
  return (
    <section className="business-card">
      <h2>Cupos por celular</h2>
      <p>
        El cupo se asigna conectado y queda fijo mientras haya cambios sin sincronizar. Las ventas
        pendientes reservan; las entregas consumen.
      </p>
      {allocatable.map((item) => (
        <ItemAllocations
          key={item.id}
          item={item}
          rows={allocations.filter((row) => row.item_id === item.id)}
          values={values[item.id]}
          feedback={feedback}
          onChange={(deviceId, value) =>
            setValues((current) => ({
              ...current,
              [item.id]: { ...(current[item.id] ?? {}), [deviceId]: value },
            }))
          }
          onSave={(equal) => void saveAllocations(item.id, equal)}
        />
      ))}
    </section>
  );
}

export function ExpenseInventoryLinks({
  client,
  business,
  expenses,
  movements,
  links,
  feedback,
  onSaved,
}: Section &
  Reload & {
    expenses: ExpenseOption[];
    movements: InventoryMovement[];
    links: ExpenseInventoryLink[];
  }) {
  const [expenseToLink, setExpenseToLink] = useState(""),
    [movementToLink, setMovementToLink] = useState("");

  async function linkExpenseAndInventory() {
    if (!expenseToLink || !movementToLink) return;
    await feedback.perform(async () => {
      const result = await client.rpc("link_business_expense_inventory", {
        p_business_id: business.id,
        p_expense_operation_id: expenseToLink,
        p_inventory_operation_id: movementToLink,
      });
      if (result.error) throw result.error;
      feedback.confirm(
        "Gasto y entrada vinculados; ningún registro ni movimiento de caja se duplicó.",
      );
      setMovementToLink("");
      setExpenseToLink("");
      await onSaved();
    });
  }

  if (!business.enabled_modules.includes("gastos") || !expenses.length) return null;
  return (
    <section className="business-card">
      <h2>Vincular compra y gasto</h2>
      <p>
        Vincula registros existentes. El enlace no vuelve a registrar gasto, existencias ni salida
        de caja.
      </p>
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="link-expense">Gasto</FieldLabel>
          <select
            id="link-expense"
            value={expenseToLink}
            onChange={(event) => setExpenseToLink(event.target.value)}
          >
            <option value="">Selecciona un gasto sin vínculo</option>
            {expenses
              .filter(
                (expense) =>
                  !links.some((link) => link.expense_operation_id === expense.operation_id),
              )
              .map((expense) => (
                <option key={expense.operation_id} value={expense.operation_id}>
                  {expense.description} · {expense.amount_minor_units}
                </option>
              ))}
          </select>
        </Field>
        <Field>
          <FieldLabel htmlFor="link-inventory">Entrada de Inventario</FieldLabel>
          <select
            id="link-inventory"
            value={movementToLink}
            onChange={(event) => setMovementToLink(event.target.value)}
          >
            <option value="">Selecciona una entrada sin vínculo</option>
            {movements
              .filter(
                (movement) =>
                  !links.some((link) => link.inventory_operation_id === movement.operation_id),
              )
              .map((movement) => (
                <option key={movement.operation_id} value={movement.operation_id}>
                  {movement.item_name} · {movement.quantity_base ?? "cantidad desconocida"} ·{" "}
                  {movement.operational_day}
                </option>
              ))}
          </select>
        </Field>
        <Button
          type="button"
          disabled={feedback.working || !expenseToLink || !movementToLink}
          onClick={() => void linkExpenseAndInventory()}
        >
          Vincular registros existentes
        </Button>
      </FieldGroup>
      {links.map((link) => (
        <article className="member-card" key={link.expense_operation_id}>
          <strong>
            {link.expense_description} ↔ {link.item_name}
          </strong>
          <p>
            {link.amount_minor_units} · {link.quantity_base ?? "cantidad desconocida"} · vínculo
            idempotente
          </p>
        </article>
      ))}
    </section>
  );
}
