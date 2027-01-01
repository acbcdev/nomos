import { State } from "@/business/page";
import { Button } from "@/components/ui/button";
import {
  formatExpenseMoney,
  type ExpenseBusiness,
  type ExpenseEntry,
  type InventoryEntryOption,
} from "./expense-views";

/** What was bought with the expense, or the Inventario entries it may have paid. */
export function ExpenseLinkBlock({
  entry,
  business,
  options,
  onLink,
}: {
  entry: ExpenseEntry;
  business: ExpenseBusiness;
  /** Null when this member may not link. */
  options: InventoryEntryOption[] | null;
  onLink: (expenseId: string, entryId: string) => void;
}) {
  if (entry.linkedPurchase)
    return (
      <div className="mt-4 border-t border-border pt-4 text-[0.8125rem]">
        <p className="text-muted-foreground">Compra en Inventario</p>
        <p className="mt-1 font-medium">{entry.linkedPurchase}</p>
      </div>
    );
  if (!options?.length) return null;

  const sameAmount = ({ cost }: InventoryEntryOption) => cost === entry.amountMinor;
  const sorted = options.toSorted((a, b) => Number(sameAmount(b)) - Number(sameAmount(a)));
  return (
    <details className="mt-4 border-t border-border pt-2" open={options.some(sameAmount)}>
      <summary className="min-h-11 cursor-pointer content-center text-[0.8125rem] font-semibold">
        Vincular con una entrada de Inventario
      </summary>
      <ul>
        {sorted.slice(0, 20).map((option) => (
          <li
            key={option.id}
            className="flex flex-wrap items-center justify-between gap-2 border-t border-border py-2.5 text-[0.8125rem]"
          >
            <span className="min-w-0">
              <b className="block font-medium">{option.item}</b>
              <small className="block text-muted-foreground">
                {option.cost ? formatExpenseMoney(option.cost, business) : "Sin valor"}
                {option.day && ` · ${option.day}`}
              </small>
            </span>
            <div className="flex items-center gap-2">
              {sameAmount(option) && <State tone="ok">Mismo valor</State>}
              <Button
                type="button"
                variant="outline"
                aria-label={`Vincular ${option.item}`}
                onClick={() => onLink(entry.id, option.id)}
              >
                Vincular
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </details>
  );
}
