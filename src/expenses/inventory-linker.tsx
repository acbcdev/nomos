import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, ItemCard } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import {
  formatExpenseMoney,
  type ExpenseBusiness,
  type ExpenseInventoryLink,
  type InventoryMovementOption,
} from "./expense-views";

export function InventoryLinker({
  business,
  rows,
  movements,
  links,
  working,
  onLink,
}: {
  business: ExpenseBusiness;
  rows: Array<{ operation_id: string; description: string; amount_minor_units: string }>;
  movements: InventoryMovementOption[];
  links: ExpenseInventoryLink[];
  working: boolean;
  onLink: (expenseId: string, movementId: string) => void;
}) {
  const [expenseToLink, setExpenseToLink] = useState("");
  const [movementToLink, setMovementToLink] = useState("");

  function submitLink() {
    if (!expenseToLink || !movementToLink) return;
    onLink(expenseToLink, movementToLink);
    setExpenseToLink("");
    setMovementToLink("");
  }

  return (
    <Card>
      <h2>Vincular compra y gasto</h2>
      <p>
        Los vínculos conectan registros existentes y no vuelven a contabilizar importes ni caja.
      </p>
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="expense-link-inventory">Entrada de Inventario</FieldLabel>
          <select
            id="expense-link-inventory"
            value={movementToLink}
            onChange={(event) => setMovementToLink(event.target.value)}
          >
            <option value="">Selecciona una entrada sin vínculo</option>
            {movements
              .filter(
                (movement) =>
                  !links.some((item) => item.inventory_operation_id === movement.operation_id),
              )
              .map((movement) => (
                <option key={movement.operation_id} value={movement.operation_id}>
                  {movement.item_name} · {movement.quantity_base ?? "cantidad desconocida"} ·{" "}
                  {movement.operational_day}
                </option>
              ))}
          </select>
        </Field>
        <Field>
          <FieldLabel htmlFor="expense-link-record">Gasto</FieldLabel>
          <select
            id="expense-link-record"
            value={expenseToLink}
            onChange={(event) => setExpenseToLink(event.target.value)}
          >
            <option value="">Selecciona un gasto sin vínculo</option>
            {rows
              .filter(
                (row) => !links.some((item) => item.expense_operation_id === row.operation_id),
              )
              .map((row) => (
                <option key={row.operation_id} value={row.operation_id}>
                  {row.description} · {formatExpenseMoney(row.amount_minor_units, business)}
                </option>
              ))}
          </select>
        </Field>
        <Button
          type="button"
          disabled={working || !expenseToLink || !movementToLink}
          onClick={submitLink}
        >
          Vincular registros
        </Button>
      </FieldGroup>
      {links.map((item) => (
        <ItemCard key={item.expense_operation_id}>
          <strong>
            {item.expense_description} ↔ {item.item_name}
          </strong>
          <p>
            {formatExpenseMoney(item.amount_minor_units, business)} ·{" "}
            {item.quantity_base ?? "cantidad desconocida"}
          </p>
        </ItemCard>
      ))}
    </Card>
  );
}
