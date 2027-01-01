import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { formatExpenseMoney } from "./expense-views";
import { useExpenseForm, type ExpenseFormInput } from "./use-expense-form";

export function ExpenseForm({
  working,
  cashExpectedMinor,
  children,
  ...input
}: ExpenseFormInput & {
  working: boolean;
  cashExpectedMinor: bigint | null;
  children?: ReactNode;
}) {
  const { business, online } = input;
  const {
    amount,
    setAmount,
    description,
    setDescription,
    payFromCash,
    setPayFromCash,
    receiptInput,
    fileName,
    fileError,
    handleFileChange,
    clearFile,
    canCollectCash,
    canPayFromCash,
    parsedAmount,
    submit,
  } = useExpenseForm(input);

  return (
    <div>
      <h2 className="mb-4 font-serif text-[1.5rem] leading-tight font-normal tracking-[-0.02em]">
        Registrar gasto
      </h2>
      <form onSubmit={submit} className="grid gap-4">
        <FieldGroup className="grid gap-4">
          <Field>
            <FieldLabel htmlFor="expense-amount">Importe ({business.currency})</FieldLabel>
            <Input
              id="expense-amount"
              inputMode="decimal"
              autoComplete="off"
              className="tabular-nums"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              required
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="expense-description">Concepto</FieldLabel>
            <Input
              id="expense-description"
              autoComplete="off"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={500}
              required
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="expense-receipt">Comprobante (opcional)</FieldLabel>
            <Input
              id="expense-receipt"
              type="file"
              accept="image/*,application/pdf"
              ref={receiptInput}
              onChange={(event) => handleFileChange(event.target.files)}
            />
            {fileName && (
              <div className="flex items-center justify-between gap-2 text-[0.8125rem] text-muted-foreground">
                <span className="min-w-0 truncate">{fileName}</span>
                <button
                  type="button"
                  className="shrink-0 font-semibold underline decoration-border underline-offset-[3px] hover:text-foreground"
                  onClick={clearFile}
                >
                  Quitar
                </button>
              </div>
            )}
            <p
              className={
                fileError
                  ? "text-[0.8125rem] font-medium text-warn"
                  : "text-[0.8125rem] text-muted-foreground"
              }
              data-error={fileError || undefined}
            >
              {fileError ||
                "JPG, PNG, WebP o PDF · máximo 5 MB. Queda en este celular hasta completar la carga."}
            </p>
          </Field>
          {canPayFromCash ? (
            <Field>
              <label className="flex min-h-10 cursor-pointer items-center gap-2 text-[0.875rem] font-medium">
                <input
                  type="checkbox"
                  className="size-4 accent-[var(--accent-ink)]"
                  checked={payFromCash}
                  onChange={(event) => setPayFromCash(event.target.checked)}
                />
                Pagado desde la caja abierta
              </label>
              <p className="text-[0.8125rem] text-muted-foreground">
                {payFromCash && parsedAmount !== null && cashExpectedMinor !== null
                  ? `Se registra también una salida de caja. Efectivo esperado: ${formatExpenseMoney(cashExpectedMinor, business)} → ${formatExpenseMoney(cashExpectedMinor - parsedAmount, business)}${online ? "" : " al sincronizar"}.`
                  : "Si el dinero salió del cajón, el gasto y una salida de caja se guardan juntos."}
              </p>
            </Field>
          ) : (
            <p className="text-[0.8125rem] text-muted-foreground">
              {canCollectCash
                ? "Caja cerrada: para pagar un gasto desde la caja, ábrela primero."
                : "Para pagar desde la caja necesitas el permiso «Cobrar en efectivo»."}
            </p>
          )}
          {!online && (
            <p className="text-[0.8125rem] text-muted-foreground">
              Sin conexión: queda «Por sincronizar» en este celular y no cambia nada más hasta
              enviarlo.
            </p>
          )}
          <Button type="submit" disabled={working} className="w-full">
            {working ? "Guardando…" : "Guardar gasto"}
          </Button>
        </FieldGroup>
      </form>
      {children}
    </div>
  );
}
