import type { ReactNode } from "react";
import { State } from "@/business/page";
import { ExpenseLinkBlock } from "./expense-link-block";
import {
  formatExpenseMoney,
  timeLabelFor,
  type ExpenseBusiness,
  type ExpenseEntry,
  type InventoryMovementOption,
} from "./expense-views";
import type { ExpenseDraft } from "./storage";

export function ExpenseDetail({
  entry,
  business,
  inventoryPermission,
  unlinkedMovements,
  online,
  working,
  onNewExpense,
  onOpenReceipt,
  onSyncEntry,
  onLink,
  children,
}: {
  entry: ExpenseEntry;
  business: ExpenseBusiness;
  inventoryPermission: boolean;
  unlinkedMovements: InventoryMovementOption[];
  online: boolean;
  working: boolean;
  onNewExpense: () => void;
  onOpenReceipt: (path: string) => void;
  onSyncEntry: (draft: ExpenseDraft) => void;
  onLink: (expenseId: string, movementId: string) => void;
  children?: ReactNode;
}) {
  return (
    <div>
      <header className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[0.8125rem] text-muted-foreground">Gasto</p>
          <h2 className="mt-0.5 font-serif text-[1.5rem] leading-tight font-normal tracking-[-0.02em] wrap-anywhere">
            {entry.concept}
          </h2>
          <p className="mt-1 text-[1.625rem] font-semibold tracking-[-0.02em] tabular-nums">
            {formatExpenseMoney(entry.amountMinor, business)}
          </p>
        </div>
        <button
          type="button"
          className="shrink-0 text-[0.8125rem] font-semibold text-muted-foreground underline decoration-border underline-offset-[3px] hover:text-foreground"
          onClick={onNewExpense}
        >
          Nuevo gasto
        </button>
      </header>
      <dl className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-3 gap-y-2 text-[0.8125rem]">
        <dt className="text-muted-foreground">Jornada</dt>
        <dd>{entry.operationalDay}</dd>
        <dt className="text-muted-foreground">Hora</dt>
        <dd className="tabular-nums">
          {timeLabelFor(entry.recordedAt, business.locale, business.time_zone) || "—"}
        </dd>
        <dt className="text-muted-foreground">Pago</dt>
        <dd>{entry.cash ? "Desde la caja abierta" : "Fuera de la caja"}</dd>
        <dt className="text-muted-foreground">Comprobante</dt>
        <dd className="flex flex-wrap items-center gap-2">
          {entry.hasReceipt ? (
            entry.pending ? (
              <span>{entry.receiptLabel} · Comprobante guardado localmente</span>
            ) : (
              <>
                <span>{entry.receiptLabel}</span>
                {entry.receiptPath && (
                  <button
                    type="button"
                    disabled={!online}
                    className="font-semibold underline decoration-border underline-offset-[3px] hover:text-foreground disabled:opacity-45"
                    onClick={() => onOpenReceipt(entry.receiptPath!)}
                  >
                    {online ? "Abrir comprobante" : "Sin conexión"}
                  </button>
                )}
              </>
            )
          ) : (
            "Sin comprobante"
          )}
        </dd>
        <dt className="text-muted-foreground">Estado</dt>
        <dd className="flex flex-wrap items-center gap-2">
          {entry.pending ? (
            <>
              <State tone="warn">Por sincronizar</State>
              {entry.draft && (
                <button
                  type="button"
                  disabled={!online || working}
                  className="font-semibold underline decoration-border underline-offset-[3px] hover:text-foreground disabled:opacity-45"
                  onClick={() => onSyncEntry(entry.draft!)}
                >
                  {online ? "Sincronizar" : "Sin conexión"}
                </button>
              )}
            </>
          ) : (
            <State tone="ok">Sincronizado</State>
          )}
        </dd>
      </dl>
      <ExpenseLinkBlock
        entry={entry}
        business={business}
        inventoryPermission={inventoryPermission}
        unlinkedMovements={unlinkedMovements}
        online={online}
        working={working}
        onLink={onLink}
      />
      {children}
    </div>
  );
}
