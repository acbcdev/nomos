import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ManualFields, PurchaseFields } from "./entry-fields";
import { useInventoryEntry, type EntryKind, type InventoryEntryInput } from "./use-inventory-entry";

export function InventoryEntry({
  canRecord,
  ...input
}: InventoryEntryInput & { canRecord: boolean }) {
  const form = useInventoryEntry(input);
  const { itemId, selectItem, entryKind, setEntryKind, amount, setAmount, recordEntry } = form;

  return (
    <Card
      className="scroll-mt-24 focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-ring"
      id="registrar-entrada"
      tabIndex={-1}
      aria-labelledby="inventory-entry-title"
    >
      <h2 id="inventory-entry-title">Registrar compra o entrada manual</h2>
      <p>
        Una compra sin contenido por paquete no modifica el saldo. Las unidades compatibles se
        convierten a la unidad base del artículo.
      </p>
      <form onSubmit={(event) => void recordEntry(event)}>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="inventory-item">Artículo</FieldLabel>
            <select
              id="inventory-item"
              value={itemId}
              onChange={(event) => void selectItem(event.target.value)}
              required
            >
              <option value="">Selecciona un artículo</option>
              {input.items.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} · saldo {item.quantity_on_hand} {item.base_unit}
                </option>
              ))}
            </select>
          </Field>
          <Field>
            <FieldLabel htmlFor="entry-kind">Tipo de entrada</FieldLabel>
            <select
              id="entry-kind"
              value={entryKind}
              onChange={(event) => setEntryKind(event.target.value as EntryKind)}
            >
              <option value="purchase">Compra</option>
              <option value="manual_entry">Entrada manual</option>
            </select>
          </Field>
          {entryKind === "purchase" ? <PurchaseFields form={form} /> : <ManualFields form={form} />}
          <Field>
            <FieldLabel htmlFor="purchase-amount">
              Precio total de compra en unidades menores (opcional)
            </FieldLabel>
            <Input
              id="purchase-amount"
              inputMode="numeric"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              placeholder="Ej. 3500"
            />
          </Field>
          <Button type="submit" disabled={input.feedback.working || !canRecord}>
            Guardar entrada
          </Button>
        </FieldGroup>
      </form>
    </Card>
  );
}
