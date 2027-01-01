import type { ReactNode } from "react";
import { X } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { ActionResult } from "@/sync/keep";

export function InventoryDialog({
  title,
  error,
  onClose,
  children,
}: {
  title: string;
  error: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="font-serif text-[1.375rem] font-normal">{title}</DialogTitle>
        </DialogHeader>
        {error && (
          <p
            role="alert"
            className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-[0.8125rem] text-destructive"
          >
            {error}
          </p>
        )}
        {children}
      </DialogContent>
    </Dialog>
  );
}

export function FeedbackBanner({
  result,
  onClose,
}: {
  result: ActionResult | null;
  onClose: () => void;
}) {
  if (!result) return null;
  return (
    <div
      className="fixed right-4 bottom-4 z-10 flex w-[min(calc(100%-32px),460px)] items-center justify-between gap-2 rounded-lg border border-[color-mix(in_oklab,var(--ok)_32%,var(--border))] bg-[color-mix(in_oklab,var(--ok)_14%,var(--card))] py-[9px] pr-[7px] pl-3 text-[0.8125rem] font-semibold text-foreground shadow-[0_4px_14px_rgb(0_0_0/0.1)] data-[error=true]:border-[color-mix(in_oklab,var(--destructive)_35%,var(--border))] data-[error=true]:bg-[color-mix(in_oklab,var(--destructive)_12%,var(--card))] data-[error=true]:text-destructive [&_button]:grid [&_button]:size-11 [&_button]:flex-none [&_button]:place-items-center [&_button]:rounded-lg [&_button:hover]:bg-[color-mix(in_oklab,var(--foreground)_8%,transparent)]"
      data-error={!result.ok}
    >
      <p role={result.ok ? "status" : "alert"}>{result.message}</p>
      <button type="button" aria-label="Cerrar aviso" onClick={onClose}>
        <X size={19} aria-hidden="true" />
      </button>
    </div>
  );
}
