import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { formatExpenseMoney } from "./expense-views";
import { useExpenseForm, type ExpenseFormInput } from "./use-expense-form";

export function ExpenseForm({
  concepts,
  canPayFromCash,
  ...input
}: ExpenseFormInput & {
  /** Concepts used before, offered while typing. */
  concepts: string[];
  canPayFromCash: boolean;
}) {
  const { business, cash } = input;
  const form = useExpenseForm(input);
  const { amountInput, receiptInput, parsedAmount, fileError } = form;
  const money = (value: bigint) => formatExpenseMoney(value, business);

  return (
    <form onSubmit={(event) => void form.submit(event)} noValidate>
      <h2 className="mb-4 font-serif text-[1.5rem] leading-tight font-normal tracking-[-0.02em]">
        Registrar gasto
      </h2>
      <FieldGroup className="grid gap-4">
        <Field>
          <FieldLabel htmlFor="expense-amount">Importe ({business.currency})</FieldLabel>
          <Input
            id="expense-amount"
            inputMode="decimal"
            autoComplete="off"
            className="tabular-nums"
            ref={amountInput}
            value={form.amount}
            onChange={(event) => form.setAmount(event.target.value)}
            required
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="expense-description">Concepto</FieldLabel>
          <Input
            id="expense-description"
            autoComplete="off"
            list="expense-concepts"
            value={form.description}
            onChange={(event) => form.setDescription(event.target.value)}
            maxLength={500}
            required
          />
          <datalist id="expense-concepts">
            {concepts.map((concept) => (
              <option key={concept} value={concept} />
            ))}
          </datalist>
        </Field>
        <Field>
          <FieldLabel htmlFor="expense-receipt">Comprobante (opcional)</FieldLabel>
          <Input
            id="expense-receipt"
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            ref={receiptInput}
            onChange={(event) => form.chooseFile(event.target.files?.[0] ?? null)}
          />
          {form.file && (
            <button
              type="button"
              className="min-h-11 w-fit text-[0.8125rem] font-semibold underline decoration-border underline-offset-[3px] hover:decoration-foreground"
              onClick={() => form.chooseFile(null)}
            >
              Quitar comprobante
            </button>
          )}
          <p
            className={`text-[0.8125rem] ${fileError ? "font-medium text-warn" : "text-muted-foreground"}`}
            role={fileError ? "alert" : undefined}
          >
            {fileError || "JPG, PNG, WebP o PDF de hasta 5 MB."}
          </p>
        </Field>
        {cash ? (
          <Field>
            <label className="flex min-h-11 cursor-pointer items-center gap-2 text-[0.875rem] font-medium">
              <input
                type="checkbox"
                className="size-4 accent-[var(--accent-ink)]"
                checked={form.fromCash}
                onChange={(event) => form.setFromCash(event.target.checked)}
              />
              Pagado desde la caja abierta
            </label>
            {form.fromCash && (
              <p className="text-[0.8125rem] text-muted-foreground tabular-nums">
                Efectivo esperado: {money(cash.expected)}
                {parsedAmount !== null && ` → ${money(cash.expected - parsedAmount)}`}
              </p>
            )}
          </Field>
        ) : (
          <p className="text-[0.8125rem] text-muted-foreground">
            {canPayFromCash
              ? "Caja cerrada: ábrela para pagar un gasto desde ella."
              : "Para pagar desde la caja necesitas el permiso para cobrar."}
          </p>
        )}
        <Button type="submit" disabled={form.saving} className="w-full tabular-nums">
          Guardar gasto{parsedAmount !== null && ` · ${money(parsedAmount)}`}
        </Button>
      </FieldGroup>
      {form.error && (
        <p role="alert" className="mt-3 text-[0.8125rem] text-destructive">
          {form.error}
        </p>
      )}
      {form.notice && (
        <p role="status" className="mt-3 text-[0.8125rem]">
          {form.notice}
        </p>
      )}
    </form>
  );
}
