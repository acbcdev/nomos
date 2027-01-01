import { X } from "lucide-react";
import { State } from "@/business/page";
import { Button } from "@/components/ui/button";
import { ExpenseLinkBlock } from "./expense-link-block";
import {
  formatExpenseMoney,
  timeLabelFor,
  type ExpenseBusiness,
  type ExpenseEntry,
  type InventoryEntryOption,
} from "./expense-views";

export function ExpenseDetail({
  entry,
  business,
  options,
  online,
  onClose,
  onOpenReceipt,
  onLink,
}: {
  entry: ExpenseEntry;
  business: ExpenseBusiness;
  options: InventoryEntryOption[] | null;
  online: boolean;
  onClose: () => void;
  onOpenReceipt: (id: string) => void;
  onLink: (expenseId: string, entryId: string) => void;
}) {
  const canOpen = online || Boolean(entry.waitingReceipt);
  return (
    <div>
      <header className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-serif text-[1.5rem] leading-tight font-normal tracking-[-0.02em] wrap-anywhere">
            {entry.concept}
          </h2>
          <p className="mt-1 text-[1.625rem] font-semibold tracking-[-0.02em] tabular-nums">
            {formatExpenseMoney(entry.amountMinor, business)}
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="-mt-2 -mr-2 size-11 flex-none"
          aria-label="Cerrar gasto"
          onClick={onClose}
        >
          <X aria-hidden="true" />
        </Button>
      </header>
      <dl className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-baseline gap-x-3 gap-y-2 text-[0.8125rem]">
        <dt className="text-muted-foreground">Fecha</dt>
        <dd className="tabular-nums">
          {[
            entry.operationalDay,
            timeLabelFor(entry.recordedAt, business.locale, business.time_zone),
          ]
            .filter(Boolean)
            .join(" · ")}
        </dd>
        <dt className="text-muted-foreground">Pago</dt>
        <dd>{entry.cash ? "Desde la caja" : "Fuera de la caja"}</dd>
        <dt className="text-muted-foreground">Comprobante</dt>
        <dd>
          {entry.hasReceipt ? (
            <>
              <button
                type="button"
                disabled={!canOpen}
                className="min-h-11 font-semibold underline decoration-border underline-offset-[3px] hover:decoration-foreground disabled:opacity-45"
                onClick={() => onOpenReceipt(entry.id)}
              >
                {canOpen ? "Abrir comprobante" : "Necesita conexión"}
              </button>
              {entry.waitingReceipt && (
                <State tone="warn" className="ml-3">
                  Por subir
                </State>
              )}
            </>
          ) : (
            "Sin comprobante"
          )}
        </dd>
        {entry.pending && (
          <>
            <dt className="text-muted-foreground">Estado</dt>
            <dd>
              <State tone="warn">Por sincronizar</State>
            </dd>
          </>
        )}
      </dl>
      <ExpenseLinkBlock entry={entry} business={business} options={options} onLink={onLink} />
    </div>
  );
}
