import { useRef, useState, type FormEvent } from "react";
import {
  RECEIPT_ERROR,
  isValidReceiptFile,
  parseExpenseAmount,
  type ExpenseBusiness,
} from "./expense-views";
import type { NewExpense } from "./use-expenses";

export type ExpenseFormInput = {
  business: ExpenseBusiness;
  /** The open cash register, when this member may take money out of it. */
  cash: { expected: bigint } | null;
  save: (expense: NewExpense) => Promise<void>;
};

/** State of the expense form. After saving it is empty and ready for the next one. */
export function useExpenseForm({ business, cash, save }: ExpenseFormInput) {
  const [fromCash, setFromCash] = useState(false);
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const amountInput = useRef<HTMLInputElement>(null);
  const receiptInput = useRef<HTMLInputElement>(null);
  const parsedAmount = parseExpenseAmount(amount, business);

  function chooseFile(next: File | null) {
    const valid = !next || isValidReceiptFile(next);
    if (!next || !valid) if (receiptInput.current) receiptInput.current.value = "";
    setFile(valid ? next : null);
    setFileError(valid ? "" : RECEIPT_ERROR);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setNotice("");
    setError("");
    const concept = description.trim();
    if (parsedAmount === null) return setError("Escribe un importe mayor que cero.");
    if (!concept) return setError("Escribe el concepto del gasto.");
    setSaving(true);
    try {
      await save({
        amount: parsedAmount,
        description: concept,
        cash: fromCash && cash !== null,
        file,
      });
      setNotice(`Guardado: ${concept}.`);
      setAmount("");
      setDescription("");
      setFromCash(false);
      chooseFile(null);
      amountInput.current?.focus();
    } catch {
      setError("No se pudo guardar en este celular. Revisa el espacio libre e inténtalo de nuevo.");
    }
    setSaving(false);
  }

  return {
    amount,
    setAmount,
    amountInput,
    description,
    setDescription,
    fromCash,
    setFromCash,
    receiptInput,
    file,
    fileError,
    chooseFile,
    parsedAmount,
    saving,
    notice,
    error,
    submit,
  };
}
