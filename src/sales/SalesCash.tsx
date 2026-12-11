import { useState } from "react";
import type { FormEvent } from "react";
import { Banknote } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { currencyScale, formatMinorUnits, parseMinorUnits } from "@/business/money";
import { salesStorage } from "./storage";
import {
  ZERO,
  type CashRegister,
  type CashSummary,
  type ParticipantDevice,
  type SalesContext,
} from "./sales-types";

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
    <section className="business-card">
      <div className="business-section-title">
        <div>
          <p className="eyebrow">01 / CAJA</p>
          <h2>
            <Banknote aria-hidden="true" /> Abrir caja del turno
          </h2>
        </div>
        <Badge variant="outline">Con conexión</Badge>
      </div>
      <form onSubmit={submit}>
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
          <fieldset className="sales-participants">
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
    </section>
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
    <section className="business-card">
      <div className="business-section-title">
        <div>
          <p className="eyebrow">CAJA ABIERTA</p>
          <h2>
            Fondo{" "}
            {formatMinorUnits(
              BigInt(cash.opening_amount_minor_units),
              business.currency,
              business.locale,
            )}
          </h2>
        </div>
        <Badge variant={isOnline ? "secondary" : "outline"}>
          {isOnline ? "Este celular participa" : "Sin conexión · cambios locales"}
        </Badge>
      </div>
      {(pendingSalesCount > 0 || isOnline) && (
        <div className="sales-sync">
          <p>
            {pendingSalesCount > 0
              ? `${pendingSalesCount} ${pendingSalesCount === 1 ? "operación pendiente" : "operaciones pendientes"} de sincronizar`
              : "Consulta cambios disponibles en el servidor."}
          </p>
          <Button variant="outline" disabled={working || !isOnline || !signedIn} onClick={onSync}>
            {pendingSalesCount ? "Sincronizar ahora" : "Actualizar operaciones"}
          </Button>
        </div>
      )}
    </section>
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
    <section className="business-card">
      <div className="business-section-title">
        <div>
          <p className="eyebrow">EFECTIVO DEL TURNO</p>
          <h2>
            Esperado{" "}
            {formatMinorUnits(
              BigInt(cashSummary.expected_amount_minor_units),
              business.currency,
              business.locale,
            )}
          </h2>
        </div>
        <Badge
          variant={
            cashSummary.participants.some(
              (participant) => participant.status !== "lost" && !participant.finished_at,
            ) || pendingSalesCount
              ? "outline"
              : "secondary"
          }
        >
          {cashSummary.participants.some(
            (participant) => participant.status !== "lost" && !participant.finished_at,
          ) || pendingSalesCount
            ? "Total parcial"
            : cashSummary.participants.some((participant) => participant.status === "lost")
              ? "Cierre con revisión"
              : "Todos sincronizados"}
        </Badge>
      </div>
      <p className="small-note">
        Fondo inicial + cobros netos + entradas − reembolsos y salidas. El efectivo recibido y el
        cambio no duplican ingresos.
      </p>
      <ul className="sales-lines">
        {cashSummary.participants.map((participant) => (
          <li key={participant.device_id}>
            <span>{participant.name ?? participant.device_id}</span>
            <strong>
              {participant.status === "lost"
                ? "Perdido · operaciones locales sin verificar"
                : participant.finished_at
                  ? "Turno terminado"
                  : "Aún puede registrar movimientos"}
            </strong>
          </li>
        ))}
        {cashSummary.movements.map((movement, index) => (
          <li key={`${movement.created_at}-${index}`}>
            <span>
              {movement.direction === "in" ? "Entrada" : "Salida"} · {movement.reason}
              <small className="small-note">
                Responsable: {movement.actor} · Celular: {movement.device_id} · Permiso:{" "}
                {movement.permission === "cash.collect" ? "Cobrar caja" : movement.permission}
              </small>
            </span>
            <strong>
              {formatMinorUnits(
                BigInt(movement.amount_minor_units),
                business.currency,
                business.locale,
              )}
            </strong>
          </li>
        ))}
      </ul>
      {cashSummary.time_review_pending && (
        <p role="status">Hay horas dudosas que deben revisarse antes del cierre.</p>
      )}
      {cashSummary.refund_review_pending && (
        <p role="status">Hay reembolsos de varios celulares pendientes de conciliación.</p>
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
    </section>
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
    <section className="business-card">
      <h2>Movimiento de caja</h2>
      <form onSubmit={(event) => void recordCashMovement(event)}>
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
    </section>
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

  async function closeCash(event: FormEvent) {
    event.preventDefault();
    if (!requirePedidosEnabled()) return;
    if (!client || !business || !cash || !actorId || !localPerson?.permissions["cash.open"]) {
      fail("Necesitas permiso para cerrar la caja.");
      return;
    }
    const count = parseMinorUnits(
      countedAmount,
      currencyScale(business.currency, business.locale),
      decimalSeparator,
    );
    if (count === null || count < ZERO) {
      fail("Escribe el efectivo contado.");
      return;
    }
    const participants = cashSummary?.participants ?? [];
    const lostDevices = participants.filter((participant) => participant.status === "lost");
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
  return (
    <section className="business-card">
      <h2>Cerrar turno de caja</h2>
      <p>
        El cierre completo espera que cada celular vigente termine y sincronice. Las cuentas
        abiertas continúan en el siguiente turno.
      </p>
      <form onSubmit={(event) => void closeCash(event)}>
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
          {cashSummary.participants.some((participant) => participant.status === "lost") && (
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
              <p className="small-note">
                El cierre queda pendiente y no se considera completo hasta recuperar las operaciones
                o declarar su pérdida irrecuperable.
              </p>
            </Field>
          )}
          <Button
            type="submit"
            disabled={
              working ||
              !isOnline ||
              pendingSalesCount > 0 ||
              cashSummary.participants.some(
                (participant) => participant.status !== "lost" && !participant.finished_at,
              ) ||
              cashSummary.time_review_pending ||
              cashSummary.refund_review_pending ||
              (cashSummary.participants.some((participant) => participant.status === "lost") &&
                !lostDeviceReason.trim())
            }
          >
            Cerrar caja
          </Button>
        </FieldGroup>
      </form>
    </section>
  );
}
