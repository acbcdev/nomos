import { useState, type FormEvent } from "react";
import { currencyScale, decimalSeparator, parseMinorUnits } from "@/business/money";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CashKeypadDialog } from "@/sales/cash-keypad";
import type { CashSummary } from "@/sales/sales-model";
import type { ActionResult } from "./home-actions";
import type { HomeBusiness } from "./home-view";

const ZERO = 0n;

export function HomeCashActions({
  summary,
  business,
  canCollect,
  canClose,
  online,
  pendingCount,
  onRecordMovement,
  onCloseCash,
}: {
  summary: CashSummary;
  business: HomeBusiness;
  canCollect: boolean;
  canClose: boolean;
  online: boolean;
  pendingCount: number;
  onRecordMovement: (input: {
    direction: "in" | "out";
    amountMinor: string;
    reason: string;
  }) => Promise<ActionResult>;
  onCloseCash: (countedMinor: string) => Promise<ActionResult>;
}) {
  const [formOpen, setFormOpen] = useState(false);
  const [direction, setDirection] = useState<"in" | "out">("out");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [keypadOpen, setKeypadOpen] = useState(false);
  const [working, setWorking] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  const currency = business.currency;
  const scale = currencyScale(currency, business.locale);
  const separator = decimalSeparator(business.locale);
  // The count is compared with what the server expects, so nothing may be left on this device.
  const closeBlocked = !online || pendingCount > 0;

  async function submitMovement(event: FormEvent) {
    event.preventDefault();
    const minor = parseMinorUnits(amount, scale, separator);
    if (minor === null || minor <= ZERO || !reason.trim()) {
      setError("Escribe un importe positivo y un concepto.");
      return;
    }
    setWorking(true);
    setError("");
    setStatus("");
    const result = await onRecordMovement({
      direction,
      amountMinor: minor.toString(),
      reason: reason.trim(),
    });
    setWorking(false);
    if (result.ok) {
      setStatus(result.message);
      setAmount("");
      setReason("");
      setFormOpen(false);
    } else {
      setError(result.message);
    }
  }

  async function confirmClose(rawValue: string) {
    const counted = parseMinorUnits(rawValue, scale, separator);
    if (counted === null || counted < ZERO) {
      setError("Escribe el efectivo contado.");
      return;
    }
    setWorking(true);
    setError("");
    setStatus("");
    const result = await onCloseCash(counted.toString());
    setWorking(false);
    setKeypadOpen(false);
    if (result.ok) setStatus(result.message);
    else setError(result.message);
  }

  return (
    <div className="grid gap-3 border-t border-border pt-3">
      <div className="flex flex-wrap gap-2">
        {canCollect && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={working}
            onClick={() => {
              setFormOpen((open) => !open);
              setError("");
            }}
          >
            {formOpen ? "Cancelar" : "Nuevo movimiento"}
          </Button>
        )}
        {canClose && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={working || closeBlocked}
            onClick={() => {
              setError("");
              setKeypadOpen(true);
            }}
          >
            Cerrar caja
          </Button>
        )}
      </div>

      {formOpen && canCollect && (
        <form
          onSubmit={(event) => void submitMovement(event)}
          className="grid gap-2.5 rounded-lg border border-border bg-background p-3"
        >
          <div className="grid gap-1">
            <label htmlFor="home-cash-direction" className="text-[0.75rem] text-muted-foreground">
              Tipo
            </label>
            <select
              id="home-cash-direction"
              value={direction}
              onChange={(event) => setDirection(event.target.value as "in" | "out")}
              className="min-h-10 rounded-lg border border-input bg-card px-2.5 text-[0.8125rem]"
            >
              <option value="out">Retiro</option>
              <option value="in">Entrada</option>
            </select>
          </div>
          <div className="grid gap-1">
            <label htmlFor="home-cash-amount" className="text-[0.75rem] text-muted-foreground">
              Importe ({currency})
            </label>
            <Input
              id="home-cash-amount"
              inputMode="decimal"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              required
            />
          </div>
          <div className="grid gap-1">
            <label htmlFor="home-cash-reason" className="text-[0.75rem] text-muted-foreground">
              Concepto
            </label>
            <Input
              id="home-cash-reason"
              value={reason}
              maxLength={500}
              onChange={(event) => setReason(event.target.value)}
              required
            />
          </div>
          {!online && (
            <p className="text-[0.75rem] text-muted-foreground">
              Sin conexión: se guarda en este dispositivo hasta sincronizar.
            </p>
          )}
          <Button type="submit" size="sm" disabled={working}>
            Guardar movimiento
          </Button>
        </form>
      )}

      {!canCollect && (
        <p className="text-[0.75rem] text-muted-foreground">
          Registrar movimientos requiere «Cobrar».
        </p>
      )}
      {!canClose && (
        <p className="text-[0.75rem] text-muted-foreground">
          Cerrar la caja requiere «Abrir y cerrar caja».
        </p>
      )}
      {canClose && (!online || pendingCount > 0) && (
        <p className="text-[0.75rem] text-muted-foreground">
          Cerrar la caja necesita conexión y cero operaciones pendientes.
        </p>
      )}
      {error && (
        <p role="alert" className="text-[0.75rem] text-destructive">
          {error}
        </p>
      )}
      {status && (
        <p role="status" className="text-[0.75rem] text-foreground">
          {status}
        </p>
      )}

      {keypadOpen && (
        <CashKeypadDialog
          open={keypadOpen}
          onOpenChange={setKeypadOpen}
          mode="close"
          title="Cerrar caja"
          referenceLabel="Efectivo esperado"
          referenceMinor={BigInt(summary.expected_amount_minor_units)}
          currency={currency}
          locale={business.locale}
          initialValue=""
          submitLabel="Confirmar cierre"
          onConfirm={confirmClose}
        />
      )}
    </div>
  );
}
