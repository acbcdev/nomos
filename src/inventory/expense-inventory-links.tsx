import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, ItemCard } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import type {
  AdministrationSection,
  ExpenseInventoryLink,
  ExpenseOption,
  InventoryMovement,
} from "./inventory-model";

export function ExpenseInventoryLinks({
  client,
  business,
  expenses,
  movements,
  links,
  feedback,
  onSaved,
}: AdministrationSection & {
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
    <Card>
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
        <ItemCard key={link.expense_operation_id}>
          <strong>
            {link.expense_description} ↔ {link.item_name}
          </strong>
          <p>
            {link.amount_minor_units} · {link.quantity_base ?? "cantidad desconocida"} · vínculo
            idempotente
          </p>
        </ItemCard>
      ))}
    </Card>
  );
}
