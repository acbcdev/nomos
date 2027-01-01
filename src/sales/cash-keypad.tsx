import { useState } from "react";
import { Delete } from "lucide-react";
import {
  currencyScale,
  decimalSeparator,
  formatInputMinorUnits,
  formatMinorUnits,
  parseMinorUnits,
  suggestedCashTenders,
} from "@/business/money";
import { State } from "@/business/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  howToCheck,
  methodLabel,
  otherMethods,
  type OtherMethod,
  type PaymentSettings,
} from "./payment-methods";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const ZERO = 0n;

function appendKeypadKey(current: string, key: string, scale: number, decimal: string) {
  if (key === decimal) {
    if (scale === 0 || current.includes(decimal)) return current;
    return current ? `${current}${decimal}` : `0${decimal}`;
  }
  if (current === "0" && key !== decimal) return key === "000" || key === "0" ? "0" : key;
  const next = `${current}${key}`;
  if (scale > 0 && next.includes(decimal)) {
    const [, fraction = ""] = next.split(decimal);
    if (fraction.length > scale) return current;
  }
  return next.slice(0, 14);
}

/** Tactile keypad sheet merged from the inicio/Cobro and caja prototypes. */
export function CashKeypadDialog({
  open,
  onOpenChange,
  mode,
  title,
  referenceLabel,
  referenceMinor,
  currency,
  locale,
  initialValue,
  submitLabel,
  onConfirm,
  payment,
  onConfirmMethod,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: "collect" | "close";
  title: string;
  referenceLabel: string;
  referenceMinor: bigint;
  currency: string;
  locale: string;
  initialValue: string;
  submitLabel?: string;
  onConfirm: (formattedValue: string) => void | Promise<void>;
  /** Other methods the business accepts; only offered together with `onConfirmMethod`. */
  payment?: PaymentSettings;
  onConfirmMethod?: (method: OtherMethod, reference: string) => void | Promise<void>;
}) {
  const [raw, setRaw] = useState(initialValue);
  const [method, setMethod] = useState<OtherMethod | "efectivo">("efectivo");
  const [reference, setReference] = useState("");
  const [sending, setSending] = useState(false);

  /** One confirmation is one charge, however many times the button is tapped. */
  function send(confirmed: void | Promise<void>) {
    setSending(true);
    void Promise.resolve(confirmed)
      .then(() => onOpenChange(false))
      .finally(() => setSending(false));
  }
  const offered =
    mode === "collect" && onConfirmMethod
      ? otherMethods.filter(([id]) => payment?.methods.includes(id))
      : [];
  const scale = currencyScale(currency, locale);
  const decimal = decimalSeparator(locale);
  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", scale === 0 ? "000" : decimal, "0"];
  const parsed = parseMinorUnits(raw, scale, decimal);
  const diff = parsed !== null ? parsed - referenceMinor : null;
  const ok =
    mode === "collect"
      ? parsed !== null && parsed >= referenceMinor && parsed > ZERO
      : parsed !== null && parsed >= ZERO;
  const tenders =
    mode === "collect"
      ? [referenceMinor, ...suggestedCashTenders(referenceMinor, currency, locale)]
      : [];

  const actionText =
    mode === "close"
      ? (submitLabel ?? "Usar este conteo")
      : parsed === null
        ? "Indica lo recibido"
        : diff! < ZERO
          ? `Faltan ${formatMinorUnits(-diff!, currency, locale)}`
          : diff === ZERO
            ? "Cobrar exacto"
            : `Cobrar · cambio ${formatMinorUnits(diff!, currency, locale)}`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm gap-4 max-sm:top-auto max-sm:bottom-0 max-sm:left-0 max-sm:w-full max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0">
        <DialogHeader className="text-left">
          <DialogTitle className="font-serif text-[1.375rem] font-normal">{title}</DialogTitle>
          <DialogDescription className="flex items-baseline justify-between gap-2 text-[0.8125rem]">
            <span>{referenceLabel}</span>
            <strong className="font-semibold text-foreground tabular-nums">
              {formatMinorUnits(referenceMinor, currency, locale)}
            </strong>
          </DialogDescription>
        </DialogHeader>
        {offered.length > 0 && (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Medio de pago">
            {([["efectivo", "Efectivo"], ...offered] as const).map(([id, label]) => (
              <Button
                key={id}
                type="button"
                size="sm"
                variant={method === id ? "default" : "outline"}
                aria-pressed={method === id}
                onClick={() => setMethod(id)}
              >
                {label}
              </Button>
            ))}
          </div>
        )}
        {method !== "efectivo" && payment && onConfirmMethod ? (
          <div className="grid gap-3">
            <p className="text-[0.875rem]">{howToCheck(method, payment)}</p>
            <label className="grid gap-1 text-[0.8125rem] font-semibold text-muted-foreground">
              Referencia (opcional)
              <Input
                autoComplete="off"
                maxLength={60}
                value={reference}
                onChange={(event) => setReference(event.target.value)}
              />
            </label>
            <div className="mt-1 grid grid-cols-[auto_1fr] gap-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Volver
              </Button>
              <Button
                type="button"
                disabled={sending}
                onClick={() => send(onConfirmMethod(method, reference.trim()))}
              >
                Confirmé el pago por {methodLabel(method)}
              </Button>
            </div>
          </div>
        ) : (
          <div className="grid gap-3">
            <label
              className="text-[0.8125rem] font-semibold text-muted-foreground"
              htmlFor="cash-keypad-display"
            >
              {mode === "collect" ? "Efectivo recibido" : "Efectivo contado"}
            </label>
            <div className="border-b border-border pb-1.5 focus-within:border-foreground">
              <input
                id="cash-keypad-display"
                className="w-full bg-transparent text-[2.5rem] leading-none font-semibold tracking-[-0.02em] text-foreground tabular-nums outline-none"
                inputMode="none"
                autoComplete="off"
                placeholder={formatMinorUnits(ZERO, currency, locale)}
                value={raw}
                onChange={(event) => setRaw(event.target.value)}
              />
              {parsed !== null && (
                <p className="mt-1 text-[0.75rem] text-muted-foreground tabular-nums">
                  {formatMinorUnits(parsed, currency, locale)}
                </p>
              )}
            </div>
            {mode === "collect" ? (
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Importes rápidos">
                {tenders.map((value) => {
                  const inputVal = formatInputMinorUnits(value, currency, locale);
                  return (
                    <Button
                      key={value.toString()}
                      type="button"
                      size="sm"
                      variant={raw === inputVal ? "default" : "outline"}
                      onClick={() => setRaw(inputVal)}
                    >
                      {value === referenceMinor
                        ? "Exacto"
                        : formatMinorUnits(value, currency, locale)}
                    </Button>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setRaw(formatInputMinorUnits(referenceMinor, currency, locale))}
                >
                  Igual al esperado
                </Button>
                {diff !== null && (
                  <State tone={diff === ZERO ? "ok" : "warn"}>
                    {diff === ZERO
                      ? "Cuadra"
                      : diff > ZERO
                        ? `Sobran ${formatMinorUnits(diff, currency, locale)}`
                        : `Faltan ${formatMinorUnits(-diff, currency, locale)}`}
                  </State>
                )}
              </div>
            )}
            <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Teclado numérico">
              {keys.map((key) => (
                <button
                  key={key}
                  type="button"
                  className="grid h-12 place-items-center rounded-lg bg-muted text-[1.125rem] font-medium tabular-nums transition-transform active:scale-[0.97]"
                  onClick={() => setRaw((current) => appendKeypadKey(current, key, scale, decimal))}
                >
                  {key}
                </button>
              ))}
              <button
                type="button"
                aria-label="Borrar"
                className="grid h-12 place-items-center rounded-lg bg-muted text-foreground transition-transform active:scale-[0.97]"
                onClick={() => setRaw((current) => current.slice(0, -1))}
              >
                <Delete size={19} strokeWidth={1.6} aria-hidden="true" />
              </button>
            </div>
            <div className="mt-1 grid grid-cols-[auto_1fr] gap-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Volver
              </Button>
              <Button type="button" disabled={!ok || sending} onClick={() => send(onConfirm(raw))}>
                {actionText}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
