import { useState } from "react";
import { formatMinorUnits } from "@/business/money";
import { Button } from "@/components/ui/button";
import { Card, ItemCard } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import type { InventoryActions } from "./inventory-actions";
import { formatQuantity, type Run } from "./inventory-model";
import type { InventoryView } from "./inventory-view";

/** Joins a purchase with the expense that paid for it; nothing is recorded again. */
export function ExpenseInventoryLinks({
  view,
  disabled,
  run,
  onLink,
}: {
  view: InventoryView;
  disabled: boolean;
  run: Run;
  onLink: InventoryActions["linkExpense"];
}) {
  const { business, items, movements, unlinkedExpenses, linkedExpenses } = view;
  const [expenseId, setExpenseId] = useState("");
  const [movementId, setMovementId] = useState("");
  const money = (amount: number) =>
    formatMinorUnits(BigInt(amount), business.currency, business.locale);
  const day = new Intl.DateTimeFormat(business.locale, {
    dateStyle: "medium",
    timeZone: business.time_zone,
  });
  const entries = movements.filter(
    ({ type, expenseId: linked, pending }) =>
      (type === "purchase" || type === "entry") && !linked && !pending,
  );

  async function link() {
    if (!(await run(() => onLink(expenseId, movementId)))) return;
    setExpenseId("");
    setMovementId("");
  }

  if (!unlinkedExpenses.length && !linkedExpenses.length) return null;
  return (
    <Card>
      <h2>Vincular compra y gasto</h2>
      <p>Une registros que ya existen. No cambia existencias ni caja.</p>
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="link-expense">Gasto</FieldLabel>
          <select
            id="link-expense"
            value={expenseId}
            onChange={(event) => setExpenseId(event.target.value)}
          >
            <option value="">Selecciona un gasto</option>
            {unlinkedExpenses.map(({ id, description, amount }) => (
              <option key={id} value={id}>
                {description} · {money(amount)}
              </option>
            ))}
          </select>
        </Field>
        <Field>
          <FieldLabel htmlFor="link-entry">Entrada</FieldLabel>
          <select
            id="link-entry"
            value={movementId}
            onChange={(event) => setMovementId(event.target.value)}
          >
            <option value="">Selecciona una entrada</option>
            {entries.map(({ id, itemId, quantity, recordedAt }) => {
              const item = items.find((entry) => entry.id === itemId);
              return (
                <option key={id} value={id}>
                  {item?.name} · {formatQuantity(quantity, item?.unit ?? "unit", business.locale)}
                  {recordedAt && ` · ${day.format(new Date(recordedAt))}`}
                </option>
              );
            })}
          </select>
        </Field>
        <Button
          type="button"
          disabled={disabled || !expenseId || !movementId}
          onClick={() => void link()}
        >
          Vincular
        </Button>
      </FieldGroup>
      {linkedExpenses.map(({ id, description, item, amount }) => (
        <ItemCard key={id}>
          {description} · {item} · {money(amount)}
        </ItemCard>
      ))}
    </Card>
  );
}
