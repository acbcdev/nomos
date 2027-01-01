import { State } from "@/business/page";
import { Button } from "@/components/ui/button";
import {
  formatExpenseMoney,
  type ExpenseBusiness,
  type ExpenseEntry,
  type InventoryMovementOption,
} from "./expense-views";

export function ExpenseLinkBlock({
  entry,
  business,
  inventoryPermission,
  unlinkedMovements,
  online,
  working,
  onLink,
}: {
  entry: ExpenseEntry;
  business: ExpenseBusiness;
  inventoryPermission: boolean;
  unlinkedMovements: InventoryMovementOption[];
  online: boolean;
  working: boolean;
  onLink: (expenseId: string, movementId: string) => void;
}) {
  if (entry.linkedPurchase) {
    return (
      <div className="mt-4 border-t border-border pt-4 text-[0.8125rem]">
        <p className="text-muted-foreground">Vinculado con Inventario</p>
        <p className="mt-1 font-medium">
          {entry.linkedPurchase.item_name} ·{" "}
          {entry.linkedPurchase.quantity_base ?? "cantidad desconocida"}
        </p>
        <p className="mt-1 text-muted-foreground">
          El vínculo no cuenta de nuevo el importe, las existencias ni la caja.
        </p>
      </div>
    );
  }
  if (!inventoryPermission) {
    return (
      <p className="mt-4 border-t border-border pt-4 text-[0.8125rem] text-muted-foreground">
        Para vincular con Inventario necesitas el permiso «Operar Inventario».
      </p>
    );
  }
  if (entry.pending) {
    return (
      <p className="mt-4 border-t border-border pt-4 text-[0.8125rem] text-muted-foreground">
        Podrás vincular este gasto con una entrada de Inventario cuando se sincronice.
      </p>
    );
  }

  const sorted = [...unlinkedMovements].sort((a, b) => {
    const aMatch = a.purchase_amount_minor_units === entry.amountMinor ? 1 : 0;
    const bMatch = b.purchase_amount_minor_units === entry.amountMinor ? 1 : 0;
    return bMatch - aMatch;
  });
  const hasSuggested = sorted.some((m) => m.purchase_amount_minor_units === entry.amountMinor);

  return (
    <div className="mt-4 border-t border-border pt-4">
      <details open={hasSuggested}>
        <summary className="cursor-pointer text-[0.8125rem] font-semibold">
          Vincular con una entrada de Inventario
        </summary>
        {sorted.length === 0 ? (
          <p className="mt-2 text-[0.8125rem] text-muted-foreground">
            No hay entradas de Inventario sin vincular.
          </p>
        ) : (
          <ul className="mt-2">
            {sorted.map((movement) => {
              const sameAmount = movement.purchase_amount_minor_units === entry.amountMinor;
              return (
                <li
                  key={movement.operation_id}
                  className="flex flex-wrap items-center justify-between gap-2 border-t border-border py-2.5 text-[0.8125rem]"
                >
                  <span className="min-w-0">
                    <b className="block font-medium">
                      {movement.item_name} · {movement.quantity_base ?? "cantidad desconocida"}
                    </b>
                    <small className="block text-muted-foreground">
                      {movement.purchase_amount_minor_units
                        ? formatExpenseMoney(movement.purchase_amount_minor_units, business)
                        : "Sin valor"}{" "}
                      · {movement.operational_day}
                    </small>
                  </span>
                  <div className="flex items-center gap-2">
                    {sameAmount && <State tone="ok">Mismo valor</State>}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!online || working}
                      onClick={() => onLink(entry.id, movement.operation_id)}
                    >
                      {online ? "Vincular" : "Sin conexión"}
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-2 text-[0.8125rem] text-muted-foreground">
          Vincula registros que ya existen; no vuelve a contar importes ni caja.
        </p>
      </details>
    </div>
  );
}
