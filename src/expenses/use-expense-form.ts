import { useRef, useState, type FormEvent } from "react";
import type { LocalDeviceAuthorization } from "@/devices/local-authorization";
import {
  RECEIPT_ERROR,
  errorText,
  isValidReceiptFile,
  parseExpenseAmount,
  type ExpenseBusiness,
} from "./expense-views";
import type { ExpenseDraft } from "./storage";

/** Runs a write and shows the message it returns, or why it failed. */
export type RunExpenseAction = (action: () => Promise<string>) => Promise<void>;

export type ExpenseFormInput = {
  business: ExpenseBusiness;
  authorization: LocalDeviceAuthorization;
  actorId: string;
  permissions: Record<string, boolean> | undefined;
  cashRegisterId: string | null;
  online: boolean;
  run: RunExpenseAction;
  storeDraft: (draft: ExpenseDraft) => Promise<void>;
  syncDraft: (draft: ExpenseDraft) => Promise<void>;
};

/** State of the expense form and the write that stores it on this phone and syncs it. */
export function useExpenseForm({
  business,
  authorization,
  actorId,
  permissions,
  cashRegisterId,
  online,
  run,
  storeDraft,
  syncDraft,
}: ExpenseFormInput) {
  const [payFromCash, setPayFromCash] = useState(false);
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [fileName, setFileName] = useState("");
  const [fileError, setFileError] = useState("");
  const receiptInput = useRef<HTMLInputElement>(null);
  const canCollectCash = Boolean(permissions?.["cash.collect"]);
  const canPayFromCash = Boolean(cashRegisterId && canCollectCash);
  const parsedAmount = parseExpenseAmount(amount, business);

  function handleFileChange(files: FileList | null) {
    const file = files?.[0] ?? null;
    if (file && !isValidReceiptFile(file)) {
      if (receiptInput.current) receiptInput.current.value = "";
      setFileName("");
      setFileError(RECEIPT_ERROR);
      return;
    }
    setFileName(file?.name ?? "");
    setFileError("");
  }

  function clearFile() {
    if (receiptInput.current) receiptInput.current.value = "";
    setFileName("");
    setFileError("");
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const file = receiptInput.current?.files?.[0] ?? null;
    void run(async () => {
      if (file && !isValidReceiptFile(file)) throw new Error(RECEIPT_ERROR);
      if (
        authorization.status !== "authorized" ||
        authorization.expiresAt <= Date.now() ||
        !permissions?.["expenses.write"]
      )
        throw new Error("Este celular no tiene permiso vigente para registrar gastos.");
      const minor = parseExpenseAmount(amount, business);
      if (minor === null) throw new Error("Escribe un importe válido mayor que cero.");
      if (!description.trim()) throw new Error("Escribe el concepto del gasto.");
      if (payFromCash && !canPayFromCash)
        throw new Error("Caja cerrada o sin permiso para registrar la salida.");

      const draft: ExpenseDraft = {
        operationId: crypto.randomUUID(),
        businessId: business.id,
        deviceId: authorization.deviceId,
        actorId,
        amount: minor.toString(),
        description: description.trim(),
        recordedAt: new Date().toISOString(),
        receipt: file
          ? { name: file.name, type: file.type, size: file.size, data: await file.arrayBuffer() }
          : null,
        cashRegisterId: payFromCash ? cashRegisterId : null,
        cashOperationId: payFromCash ? crypto.randomUUID() : null,
        status: "pending",
      };
      await storeDraft(draft);
      setAmount("");
      setDescription("");
      setPayFromCash(false);
      clearFile();
      if (!online) return "Gasto guardado en este celular. Pendiente de sincronizar.";
      try {
        await syncDraft(draft);
      } catch (cause) {
        // The draft is already stored: report why it did not sync without inviting a second entry.
        throw new Error(
          `Gasto guardado en este celular, no lo registres de nuevo. Falló la sincronización: ${errorText(cause)}`,
          { cause },
        );
      }
      return payFromCash ? "Gasto registrado y salida de caja guardada." : "Gasto registrado.";
    });
  }

  return {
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
  };
}
