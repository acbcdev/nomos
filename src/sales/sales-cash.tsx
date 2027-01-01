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
import { salesStorage } from "./storage";
import {
  ZERO,
  type CashRegister,
  type CashSummary,
  type ParticipantDevice,
  type SalesContext,
} from "./sales-model";

const card = "grid gap-4 rounded-lg border border-border bg-card p-5";

export function OpenCash({
  ctx,
  participantDevices,
  participatingDeviceIds,
  onParticipantChange,
  onOpen,
}: {
  ctx: SalesContext;
  participantDevices: ParticipantDevice[];
  participatingDeviceIds: string[];
  onParticipantChange: (deviceId: string, participates: boolean) => void;
  onOpen: (openingAmount: string) => Promise<void>;
}) {
  const { business, device, working } = ctx;
  const [openingAmount, setOpeningAmount] = useState("");
  const participating = new Set(participatingDeviceIds);

  function submit(event: FormEvent) {
    event.preventDefault();
    void onOpen(openingAmount);
  }

  return (
    <Section
      id="sales-open-cash"
      title="Abrir caja del turno"
      action={<State tone="ok">Con conexión</State>}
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
          <fieldset className="grid gap-2.5 rounded-xl border border-border p-3 [&_label]:grid [&_label]:grid-cols-[auto_1fr] [&_label]:items-center [&_label]:gap-x-2.5 [&_label]:gap-y-1 [&_label_small]:col-start-2 [&_label_small]:text-muted-foreground [&_legend]:px-1 [&_legend]:text-[0.9rem] [&_legend]:font-semibold">
            <legend>Celulares que participarán en esta caja</legend>
            {participantDevices.map((participant) => (
              <label key={participant.device_id}>
                <input
                  type="checkbox"
                  checked={participating.has(participant.device_id)}
                  onChange={(event) =>
                    onParticipantChange(participant.device_id, event.target.checked)
                  }
                />
                <span>{participant.name}</span>
                <small>Autorizado hasta {new Date(participant.expires_at).toLocaleString()}</small>
              </label>
            ))}
          </fieldset>
          <Button type="button" disabled={working || !participating.has(device)} onClick={submit}>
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
  signedIn,
  onSync,
}: {
  ctx: SalesContext;
  cash: CashRegister;
  pendingSalesCount: number;
  signedIn: boolean;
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
          {isOnline ? "Este celular participa" : "Sin conexión · cambios locales"}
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
          <Button variant="outline" disabled={working || !isOnline || !signedIn} onClick={onSync}>
            {pendingSalesCount ? "Sincronizar ahora" : "Actualizar operaciones"}
          </Button>
        </div>
      )}
    </Section>
  );
}

export function CashSummaryCard({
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
  const {
    client,
    business,
    device,
    actorId,
    isOnline,
    working,
    perform,
    fail,
    confirm,
    refresh,
    requirePedidosEnabled,
  } = ctx;

  async function finishCashParticipation() {
    if (!requirePedidosEnabled()) return;
    if (!client || !business || !cash || !actorId || !isOnline) {
      fail("Sincroniza este celular con conexión antes de terminar su participación.");
      return;
    }
    const pending = await salesStorage.pending(business.id);
    if (pending.length) {
      fail(`Sincroniza sus ${pending.length} operaciones antes de terminar este celular.`);
      return;
    }
    await perform(async () => {
      fail("");
      const { error } = await client.rpc("finish_business_cash_participation", {
        p_register_id: cash.id,
        p_device_id: device,
        p_actor_id: actorId,
      });
      if (error) fail(error.message);
      else {
        await refresh();
        confirm("Este celular terminó y sincronizó sus movimientos de caja.");
      }
    });
  }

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
          <ul className="text-[0.8125rem]" aria-label="Celulares de esta caja">
            {cashSummary.participants.map((participant) => {
              const lost = participant.status === "lost";
              const finished = Boolean(participant.finished_at);
              return (
                <li
                  key={participant.device_id}
                  className="flex flex-wrap items-baseline justify-between gap-2 border-t border-border py-2"
                >
                  <span className="font-medium">{participant.name ?? participant.device_id}</span>
                  <State tone={lost ? "warn" : finished ? "none" : "ok"}>
                    {lost
                      ? "Perdido · operaciones locales sin verificar"
                      : finished
                        ? "Turno terminado"
                        : "Aún puede registrar movimientos"}
                  </State>
                </li>
              );
            })}
          </ul>
          {cashSummary.time_review_pending && (
            <p className="text-[0.8125rem] text-warn" role="status">
              Hay horas dudosas que deben revisarse antes del cierre.
            </p>
          )}
          {cashSummary.refund_review_pending && (
            <p className="text-[0.8125rem] text-warn" role="status">
              Hay reembolsos de varios celulares pendientes de conciliación.
            </p>
          )}
          {cashSummary.participants.some(
            (participant) =>
              participant.device_id === device &&
              participant.status !== "lost" &&
              !participant.finished_at,
          ) && (
            <Button
              variant="outline"
              disabled={working || !isOnline || pendingSalesCount > 0}
              onClick={() => void finishCashParticipation()}
            >
              Terminar y sincronizar este celular
            </Button>
          )}
        </div>
        <div className="min-w-0">
          <CashMovementsList movements={cashSummary.movements} business={business} />
        </div>
      </div>
    </Section>
  );
}

export function CashMovement({
  ctx,
  cash,
  cashSummary,
}: {
  ctx: SalesContext;
  cash: CashRegister;
  cashSummary: CashSummary;
}) {
  const {
    client,
    business,
    device,
    actorId,
    authorization,
    isOnline,
    localPerson,
    decimalSeparator,
    working,
    perform,
    fail,
    confirm,
    refresh,
    requirePedidosEnabled,
    offlineAllowed,
    countQueuedOperation,
  } = ctx;
  const [movementDirection, setMovementDirection] = useState<"in" | "out">("out");
  const [movementAmount, setMovementAmount] = useState("");
  const [movementReason, setMovementReason] = useState("");

  async function recordCashMovement(event: FormEvent) {
    event.preventDefault();
    if (!requirePedidosEnabled()) return;
    if (!client || !business || !cash || !actorId) {
      fail("Necesitas una caja abierta y una sesión local autorizada.");
      return;
    }
    const participant = cashSummary?.participants.find((item) => item.device_id === device);
    if (!participant || participant.finished_at) {
      fail("Este celular ya terminó su participación en la caja.");
      return;
    }
    const amountMinor = parseMinorUnits(
      movementAmount,
      currencyScale(business.currency, business.locale),
      decimalSeparator,
    );
    if (amountMinor === null || amountMinor <= ZERO || !movementReason.trim()) {
      fail("Escribe un importe positivo y un concepto.");
      return;
    }
    await perform(async () => {
      fail("");
      const recordedAt = new Date().toISOString();
      if (!isOnline) {
        if (!offlineAllowed() || !localPerson?.permissions["cash.collect"]) {
          fail("Este celular no tiene permiso vigente para registrar movimientos.");
          return;
        }
        await salesStorage.enqueue({
          operationId: crypto.randomUUID(),
          businessId: business.id,
          deviceId: device,
          authorizationId: authorization?.authorizationId,
          actorId,
          kind: "cash_movement",
          payload: {
            registerId: cash.id,
            direction: movementDirection,
            amount: amountMinor.toString(),
            reason: movementReason.trim(),
          },
          createdAt: recordedAt,
          status: "pending",
        });
        countQueuedOperation();
        confirm(
          "Movimiento guardado en este celular; el total visible queda parcial hasta sincronizar.",
        );
      } else {
        const { error } = await client.rpc("create_business_cash_movement", {
          p_operation_id: crypto.randomUUID(),
          p_business_id: business.id,
          p_register_id: cash.id,
          p_device_id: device,
          p_actor_id: actorId,
          p_direction: movementDirection,
          p_amount: amountMinor.toString(),
          p_reason: movementReason.trim(),
          p_recorded_at: recordedAt,
        });
        if (error) fail(error.message);
        else {
          confirm("Movimiento de caja registrado.");
          await refresh();
        }
      }
      setMovementAmount("");
      setMovementReason("");
    });
  }
  return (
    <Section id="sales-cash-movement" title="Movimiento de caja">
      <form className={card} onSubmit={(event) => void recordCashMovement(event)}>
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
              Sin conexión: se guarda en este celular y no suma al total hasta sincronizar.
            </p>
          )}
          <Button
            type="submit"
            disabled={
              working ||
              !localPerson?.permissions["cash.collect"] ||
              !cashSummary.participants.some(
                (participant) => participant.device_id === device && !participant.finished_at,
              )
            }
          >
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
  const {
    client,
    business,
    device,
    actorId,
    isOnline,
    localPerson,
    decimalSeparator,
    working,
    perform,
    fail,
    confirm,
    refresh,
    requirePedidosEnabled,
    markReviewQueueChanged,
  } = ctx;
  const [countedAmount, setCountedAmount] = useState("");
  const [lostDeviceReason, setLostDeviceReason] = useState("");
  const [keypadOpen, setKeypadOpen] = useState(false);

  const scale = currencyScale(business.currency, business.locale);
  const expectedMinor = BigInt(cashSummary.expected_amount_minor_units);
  const parsedCount = parseMinorUnits(countedAmount, scale, decimalSeparator);
  const diff = parsedCount !== null ? parsedCount - expectedMinor : null;
  const lostDevices = cashSummary.participants.filter(
    (participant) => participant.status === "lost",
  );
  const closeBlocked =
    working ||
    !isOnline ||
    pendingSalesCount > 0 ||
    cashSummary.participants.some(
      (participant) => participant.status !== "lost" && !participant.finished_at,
    ) ||
    cashSummary.time_review_pending ||
    cashSummary.refund_review_pending ||
    (lostDevices.length > 0 && !lostDeviceReason.trim());

  async function submitCounted(rawCount: string) {
    if (!requirePedidosEnabled()) return;
    if (!client || !business || !cash || !actorId || !localPerson?.permissions["cash.open"]) {
      fail("Necesitas permiso para cerrar la caja.");
      return;
    }
    const count = parseMinorUnits(rawCount, scale, decimalSeparator);
    if (count === null || count < ZERO) {
      fail("Escribe el efectivo contado.");
      return;
    }
    const participants = cashSummary?.participants ?? [];
    if (
      pendingSalesCount ||
      participants.some(
        (participant) => participant.status !== "lost" && !participant.finished_at,
      ) ||
      cashSummary?.time_review_pending ||
      cashSummary?.refund_review_pending
    ) {
      fail(
        "La caja sigue parcial: sincroniza y termina todos los celulares vigentes y resuelve las revisiones pendientes.",
      );
      return;
    }
    if (lostDevices.length > 0 && !lostDeviceReason.trim()) {
      fail(
        "Justifica el cierre mientras hay operaciones locales no verificadas de un celular perdido.",
      );
      return;
    }
    await perform(async () => {
      fail("");
      const { data, error } = await client.rpc("close_business_cash", {
        p_operation_id: crypto.randomUUID(),
        p_business_id: business.id,
        p_device_id: device,
        p_actor_id: actorId,
        p_counted_amount: count.toString(),
        p_lost_device_reason: lostDevices.length ? lostDeviceReason.trim() : null,
      });
      if (error) fail(error.message);
      else {
        await refresh();
        setCountedAmount("");
        setLostDeviceReason("");
        markReviewQueueChanged();
        confirm(
          data.review_status === "pending"
            ? `Caja cerrada con revisión pendiente por ${lostDevices.map((entry) => entry.name ?? entry.device_id).join(", ")}. Diferencia: ${formatMinorUnits(BigInt(data.difference_minor_units ?? "0"), business.currency, business.locale)}. El cierre no figura completo.`
            : `Caja cerrada. Diferencia: ${formatMinorUnits(BigInt(data.difference_minor_units ?? "0"), business.currency, business.locale)}. Las cuentas abiertas continúan en el siguiente turno.`,
        );
      }
    });
  }

  function closeCash(event: FormEvent) {
    event.preventDefault();
    void submitCounted(countedAmount);
  }

  return (
    <Section id="sales-close-cash" title="Cerrar turno de caja">
      <form className={card} onSubmit={closeCash}>
        <p className="text-[0.8125rem] text-muted-foreground">
          El cierre completo espera que cada celular vigente termine y sincronice. Las cuentas
          abiertas continúan en el siguiente turno.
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
          {lostDevices.length > 0 && (
            <Field>
              <FieldLabel htmlFor="lost-device-close-reason">
                Motivo del cierre con celulares perdidos
              </FieldLabel>
              <Input
                id="lost-device-close-reason"
                value={lostDeviceReason}
                onChange={(event) => setLostDeviceReason(event.target.value)}
                maxLength={500}
                required
              />
              <p className="text-[0.8125rem] text-muted-foreground">
                El cierre queda pendiente y no se considera completo hasta recuperar las operaciones
                o declarar su pérdida irrecuperable.
              </p>
            </Field>
          )}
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
