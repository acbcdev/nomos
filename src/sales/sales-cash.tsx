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
import { Section, State } from "@/business/page";
import { CashKeypadDialog } from "./cash-keypad";
import { CashMovementsList, CashOverview } from "./cash-breakdown";
import { ZERO, type CashRegister, type CashSummary, type SalesContext } from "./sales-model";

const card = "grid gap-4 rounded-lg border border-border bg-card p-5";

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
    <Section
      id="sales-open-cash"
      title="Abrir caja del turno"
      action={
        <State tone={isOnline ? "ok" : "warn"}>{isOnline ? "Con conexión" : "Sin conexión"}</State>
      }
    >
      <form className={card} onSubmit={submit}>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="opening-amount">Fondo inicial ({business.currency})</FieldLabel>
            <Input
              id="opening-amount"
              inputMode="decimal"
              value={openingAmount}
              onChange={(event) => setOpeningAmount(event.target.value)}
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
    </Section>
  );
}

export function CashStatus({
  ctx,
  cash,
  pendingSalesCount,
  onSync,
}: {
  ctx: SalesContext;
  cash: CashRegister;
  pendingSalesCount: number;
  onSync: () => void;
}) {
  const { business, isOnline, working } = ctx;

  return (
    <Section
      id="sales-cash-status"
      title={`Fondo ${formatMinorUnits(
        BigInt(cash.opening_amount_minor_units),
        business.currency,
        business.locale,
      )}`}
      action={
        <State tone={isOnline ? "ok" : "warn"}>
          {isOnline ? "Con conexión" : "Sin conexión · cambios locales"}
        </State>
      }
    >
      {(pendingSalesCount > 0 || isOnline) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card px-5 py-3.5 text-[0.875rem]">
          <p className="text-muted-foreground">
            {pendingSalesCount > 0
              ? `${pendingSalesCount} ${pendingSalesCount === 1 ? "operación pendiente" : "operaciones pendientes"} de sincronizar`
              : "Consulta cambios disponibles en el servidor."}
          </p>
          <Button variant="outline" disabled={working || !isOnline} onClick={onSync}>
            {pendingSalesCount ? "Sincronizar ahora" : "Actualizar operaciones"}
          </Button>
        </div>
      )}
    </Section>
  );
}

export function CashSummaryCard({
  ctx,
  cashSummary,
  pendingSalesCount,
}: {
  ctx: SalesContext;
  cashSummary: CashSummary;
  pendingSalesCount: number;
}) {
  const { business, isOnline } = ctx;
  return (
    <Section id="sales-cash-summary" title="Efectivo del turno">
      <div className="grid gap-6 rounded-lg border border-border bg-card p-5 min-[860px]:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <div className="grid content-start gap-4">
          <CashOverview
            summary={cashSummary}
            business={business}
            pendingCount={pendingSalesCount}
            online={isOnline}
          />
          <p className="text-[0.8125rem] text-muted-foreground">
            Fondo inicial + cobros netos + entradas − reembolsos y salidas. El efectivo recibido y
            el cambio no duplican ingresos.
          </p>
        </div>
        <div className="min-w-0">
          <CashMovementsList movements={cashSummary.movements} business={business} />
        </div>
      </div>
    </Section>
  );
}

export function CashMovement({ ctx, cash }: { ctx: SalesContext; cash: CashRegister }) {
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
      setMovementAmount("");
      setMovementReason("");
    });
  }
  return (
    <Section id="sales-cash-movement" title="Movimiento de caja">
      <form className={card} onSubmit={(event) => recordCashMovement(event)}>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="movement-direction">Dirección del movimiento</FieldLabel>
            <select
              id="movement-direction"
              value={movementDirection}
              onChange={(event) => setMovementDirection(event.target.value as "in" | "out")}
            >
              <option value="in">Entrada de efectivo</option>
              <option value="out">Retiro de efectivo</option>
            </select>
          </Field>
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
          <Button type="submit" disabled={working}>
            Registrar movimiento
          </Button>
        </FieldGroup>
      </form>
    </Section>
  );
}

export function CloseCash({
  ctx,
  cash,
  cashSummary,
  pendingSalesCount,
}: {
  ctx: SalesContext;
  cash: CashRegister;
  cashSummary: CashSummary;
  pendingSalesCount: number;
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
      setCountedAmount("");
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
    <Section id="sales-close-cash" title="Cerrar turno de caja">
      <form className={card} onSubmit={closeCash}>
        <p className="text-[0.8125rem] text-muted-foreground">
          Sincroniza antes de cerrar. Las cuentas abiertas continúan en el siguiente turno.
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
          <Button type="submit" disabled={closeBlocked}>
            Cerrar caja
          </Button>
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
    </Section>
  );
}
