import { useState } from "react";
import type { FormEvent } from "react";
import { Calculator } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  currencyScale,
  formatInputMinorUnits,
  formatMinorUnits,
  parseMinorUnits,
} from "@/business/money";
import { State } from "@/business/page";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { panel, PanelHead } from "./panel";
import { CashKeypadDialog } from "./cash-keypad";
import { CashMovementsList, CashOverview } from "./cash-breakdown";
import { ZERO, type CashRegister, type CashSummary, type SalesContext } from "./sales-model";

export function OpenCash({ ctx }: { ctx: SalesContext }) {
  const { business, isOnline, working, decimalSeparator, perform, record, fail, confirm } = ctx;
  const [openingAmount, setOpeningAmount] = useState("");

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!ctx.requirePedidosEnabled()) return;
    const minor = parseMinorUnits(
      openingAmount,
      currencyScale(business.currency, business.locale),
      decimalSeparator,
    );
    if (minor === null || minor < ZERO) return fail("Escribe un fondo inicial válido.");
    void perform(async () => {
      if (await record("cash.open", { opening_amount: Number(minor) })) confirm("Caja abierta.");
    });
  }

  return (
    <section className={`${panel} flex-none`} aria-label="Abrir caja">
      <PanelHead title="Abre la caja" />
      <p className="text-[0.8125rem] text-muted-foreground">
        Con la caja abierta puedes atender mesas y cobrar.
      </p>
      <form onSubmit={submit}>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="opening-amount">Fondo inicial ({business.currency})</FieldLabel>
            <Input
              id="opening-amount"
              inputMode="decimal"
              value={openingAmount}
              onChange={(event) => setOpeningAmount(event.target.value)}
              autoComplete="off"
              required
            />
          </Field>
          {!isOnline && (
            <p className="text-[0.8125rem] text-muted-foreground">
              Abrir la caja necesita conexión: el negocio tiene un solo turno abierto.
            </p>
          )}
          <Button type="submit" disabled={working || !isOnline}>
            Abrir caja
          </Button>
        </FieldGroup>
      </form>
    </section>
  );
}

/** The open shift: expected cash, its movements and, one step away, recording one or closing. */
export function CashDialog({
  ctx,
  cash,
  cashSummary,
  pendingSalesCount,
  onClose,
}: {
  ctx: SalesContext;
  cash: CashRegister;
  cashSummary: CashSummary;
  pendingSalesCount: number;
  onClose: () => void;
}) {
  const [step, setStep] = useState<"summary" | "movement" | "close">("summary");
  const titles = { summary: "Caja", movement: "Nuevo movimiento", close: "Cerrar caja" };
  const back = () => setStep("summary");
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="gap-5 sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-serif text-[1.625rem] font-normal">
            {titles[step]}
          </DialogTitle>
          <DialogDescription className="sr-only">Efectivo del turno abierto.</DialogDescription>
        </DialogHeader>
        {step === "summary" ? (
          <>
            <CashOverview
              summary={cashSummary}
              business={ctx.business}
              pendingCount={pendingSalesCount}
              online={ctx.isOnline}
            />
            <div className="flex flex-wrap gap-2">
              {ctx.can("payments.write") && (
                <Button variant="outline" onClick={() => setStep("movement")}>
                  Nuevo movimiento
                </Button>
              )}
              {ctx.can("cash_registers.write") && (
                <Button variant="outline" onClick={() => setStep("close")}>
                  Cerrar caja
                </Button>
              )}
            </div>
            <CashMovementsList
              movements={cashSummary.movements}
              business={ctx.business}
              limit={4}
            />
          </>
        ) : step === "movement" ? (
          <CashMovement ctx={ctx} cash={cash} onDone={back} />
        ) : (
          <CloseCash
            ctx={ctx}
            cash={cash}
            cashSummary={cashSummary}
            pendingSalesCount={pendingSalesCount}
            onDone={onClose}
            onBack={back}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function CashMovement({
  ctx,
  cash,
  onDone,
}: {
  ctx: SalesContext;
  cash: CashRegister;
  onDone: () => void;
}) {
  const { business, isOnline, decimalSeparator, working, perform, record, fail, confirm } = ctx;
  const [movementDirection, setMovementDirection] = useState<"in" | "out">("out");
  const [movementAmount, setMovementAmount] = useState("");
  const [movementReason, setMovementReason] = useState("");

  function recordCashMovement(event: FormEvent) {
    event.preventDefault();
    if (!ctx.requirePedidosEnabled()) return;
    const amount = parseMinorUnits(
      movementAmount,
      currencyScale(business.currency, business.locale),
      decimalSeparator,
    );
    if (amount === null || amount <= ZERO || !movementReason.trim())
      return fail("Escribe un importe positivo y un concepto.");
    void perform(async () => {
      const done = await record("cash.movement", {
        cash_register_id: cash.id,
        direction: movementDirection,
        amount: Number(amount),
        reason: movementReason.trim(),
      });
      if (!done) return;
      confirm("Movimiento de caja registrado.");
      onDone();
    });
  }
  return (
    <form className="grid gap-4" onSubmit={(event) => recordCashMovement(event)}>
      <FieldGroup>
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Tipo de movimiento">
          {(
            [
              ["out", "Retiro"],
              ["in", "Entrada"],
            ] as const
          ).map(([direction, label]) => (
            <Button
              key={direction}
              type="button"
              variant={movementDirection === direction ? "secondary" : "outline"}
              aria-pressed={movementDirection === direction}
              onClick={() => setMovementDirection(direction)}
            >
              {label}
            </Button>
          ))}
        </div>
        <Field>
          <FieldLabel htmlFor="movement-amount">Importe ({business.currency})</FieldLabel>
          <Input
            id="movement-amount"
            inputMode="decimal"
            value={movementAmount}
            onChange={(event) => setMovementAmount(event.target.value)}
            required
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="movement-reason">Concepto</FieldLabel>
          <Input
            id="movement-reason"
            value={movementReason}
            onChange={(event) => setMovementReason(event.target.value)}
            maxLength={500}
            required
          />
        </Field>
        {!isOnline && (
          <p className="text-[0.8125rem] text-muted-foreground">
            Sin conexión: se guarda en este celular y se envía al sincronizar.
          </p>
        )}
        <div className="grid grid-cols-[auto_1fr] gap-2">
          <Button type="button" variant="outline" onClick={onDone}>
            Volver
          </Button>
          <Button type="submit" disabled={working}>
            Registrar
          </Button>
        </div>
      </FieldGroup>
    </form>
  );
}

function CloseCash({
  ctx,
  cash,
  cashSummary,
  pendingSalesCount,
  onDone,
  onBack,
}: {
  ctx: SalesContext;
  cash: CashRegister;
  cashSummary: CashSummary;
  pendingSalesCount: number;
  onDone: () => void;
  onBack: () => void;
}) {
  const { business, isOnline, decimalSeparator, working, perform, record, fail, confirm } = ctx;
  const [countedAmount, setCountedAmount] = useState("");
  const [keypadOpen, setKeypadOpen] = useState(false);

  const scale = currencyScale(business.currency, business.locale);
  const expectedMinor = BigInt(cashSummary.expected_amount_minor_units);
  const parsedCount = parseMinorUnits(countedAmount, scale, decimalSeparator);
  const diff = parsedCount !== null ? parsedCount - expectedMinor : null;
  // The count is compared with what the server expects, so nothing may be left on this device.
  const closeBlocked = working || !isOnline || pendingSalesCount > 0;

  function submitCounted(rawCount: string) {
    if (!ctx.requirePedidosEnabled()) return;
    const count = parseMinorUnits(rawCount, scale, decimalSeparator);
    if (count === null || count < ZERO) return fail("Escribe el efectivo contado.");
    void perform(async () => {
      const done = await record("cash.close", {
        cash_register_id: cash.id,
        counted_amount: Number(count),
      });
      if (!done) return;
      onDone();
      confirm(
        `Caja cerrada. Diferencia: ${formatMinorUnits(count - expectedMinor, business.currency, business.locale)}. Las cuentas abiertas continúan en el siguiente turno.`,
      );
    });
  }

  function closeCash(event: FormEvent) {
    event.preventDefault();
    submitCounted(countedAmount);
  }

  return (
    <>
      <form className="grid gap-4" onSubmit={closeCash}>
        <p className="text-[0.8125rem] text-muted-foreground">
          {!isOnline
            ? "Cerrar la caja necesita conexión."
            : pendingSalesCount > 0
              ? "Se cierra cuando termine de enviarse lo pendiente."
              : "Cuenta el efectivo del cajón. Las cuentas abiertas siguen en el próximo turno."}
        </p>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="cash-counted">Efectivo contado ({business.currency})</FieldLabel>
            <Input
              id="cash-counted"
              inputMode="decimal"
              value={countedAmount}
              onChange={(event) => setCountedAmount(event.target.value)}
              required
            />
          </Field>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                setCountedAmount(
                  formatInputMinorUnits(expectedMinor, business.currency, business.locale),
                )
              }
            >
              Igual al esperado
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => setKeypadOpen(true)}>
              <Calculator data-icon="inline-start" aria-hidden="true" /> Teclado numérico
            </Button>
            {diff !== null && (
              <State tone={diff === ZERO ? "ok" : "warn"}>
                {diff === ZERO
                  ? "Cuadra"
                  : diff > ZERO
                    ? `Sobran ${formatMinorUnits(diff, business.currency, business.locale)}`
                    : `Faltan ${formatMinorUnits(-diff, business.currency, business.locale)}`}
              </State>
            )}
          </div>
          <div className="grid grid-cols-[auto_1fr] gap-2">
            <Button type="button" variant="outline" onClick={onBack}>
              Volver
            </Button>
            <Button type="submit" disabled={closeBlocked}>
              Cerrar caja
            </Button>
          </div>
        </FieldGroup>
      </form>
      <CashKeypadDialog
        key={`${keypadOpen}-${countedAmount}`}
        open={keypadOpen}
        onOpenChange={setKeypadOpen}
        mode="close"
        title="Contar efectivo de cierre"
        referenceLabel="Efectivo esperado"
        referenceMinor={expectedMinor}
        currency={business.currency}
        locale={business.locale}
        initialValue={countedAmount}
        submitLabel="Usar conteo"
        onConfirm={(value) => {
          setCountedAmount(value);
        }}
      />
    </>
  );
}
