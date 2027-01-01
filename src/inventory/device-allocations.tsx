import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, ItemCard } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type {
  AdministrationSection,
  DeviceAllocation,
  Feedback,
  InventoryItem,
} from "./inventory-model";

type AllocationValues = Record<string, Record<string, string>>;

/** Shows the backend's assigned quantity for every device after each load. */
function withAssignedQuantities(previous: AllocationValues, allocations: DeviceAllocation[]) {
  return Object.fromEntries(
    allocations.map((row) => [
      row.item_id,
      { ...previous[row.item_id], [row.device_id]: String(row.assigned_quantity) },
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
    <ItemCard>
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
          <div className="flex flex-wrap gap-2.5">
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
    </ItemCard>
  );
}

export function DeviceAllocations({
  client,
  business,
  items,
  allocations,
  feedback,
  onSaved,
}: AdministrationSection & { items: InventoryItem[]; allocations: DeviceAllocation[] }) {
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
    <Card>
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
              [item.id]: { ...current[item.id], [deviceId]: value },
            }))
          }
          onSave={(equal) => void saveAllocations(item.id, equal)}
        />
      ))}
    </Card>
  );
}
