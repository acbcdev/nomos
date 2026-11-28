import { useState } from "react";
import type { FormEvent } from "react";
import { Check, CircleAlert, Send, Sparkles, X } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { formatMinorUnits } from "@/business/money";
import {
  evaluateManualSalesChat,
  manualChatEvaluationVersion,
  manualSalesProposalInvariantViolation,
  requestManualSalesProposal,
  validateManualSalesProposal,
} from "./manual-assistant";
import type { ManualSalesContext, ManualSalesProposal } from "./manual-assistant";

type Props = {
  context: ManualSalesContext;
  canUse: boolean;
  canConfigure: boolean;
  configurationHash: string;
  settings: ManualChatSettings | null;
  onEvaluation: (
    model: string,
    result: EvaluationResult,
    limits: { dailyLimit: number; inputRate: number; outputRate: number },
  ) => Promise<void>;
  onEvaluationUsage: (
    model: string,
    configurationHash: string,
    inputTokens: number,
    outputTokens: number,
    limits: { dailyLimit: number; inputRate: number; outputRate: number },
  ) => Promise<boolean>;
  onEvaluationFinished: () => Promise<void>;
  onToggle: (enabled: boolean) => Promise<void>;
  onApprove: (proposal: ManualSalesProposal) => Promise<void>;
  onUsage: (inputTokens: number, outputTokens: number) => Promise<void>;
  onIncident: (reason: string) => Promise<void>;
};

export type ManualChatSettings = {
  enabled: boolean;
  model: string;
  evaluation_version: string;
  configuration_hash: string;
  exact_proposal_rate: number;
  clarification_rate: number;
  invariant_violations: number;
  daily_limit_usd: number;
  input_usd_per_million: number;
  output_usd_per_million: number;
  evaluated_at: string;
  daily_cost_usd: number;
};
type EvaluationResult = Awaited<ReturnType<typeof evaluateManualSalesChat>>;

const actionNames: Record<ManualSalesProposal["action"], string> = {
  clarify: "Aclaración",
  open_account: "Abrir cuenta",
  add_item: "Agregar producto",
  move_item: "Separar producto entre cuentas",
  prepare: "Marcar preparación",
  deliver: "Marcar entrega",
  cancel_account: "Cancelar cuenta",
  pay: "Cobrar cuenta completa",
  receipt: "Consultar o reimprimir recibo",
  refund: "Reembolsar en efectivo",
  correct_payment: "Corregir registro de cobro",
  cancel_paid_item: "Cancelar producto cobrado",
  cash_movement: "Registrar movimiento de caja",
  open_cash: "Abrir caja",
  close_cash: "Cerrar caja",
  create_table: "Crear mesa",
  release_table: "Liberar mesa",
};

export function ManualAssistant({
  context,
  canUse,
  canConfigure,
  configurationHash,
  settings,
  onEvaluation,
  onEvaluationUsage,
  onEvaluationFinished,
  onToggle,
  onApprove,
  onUsage,
  onIncident,
}: Props) {
  const [apiKey, setApiKey] = useState("");
  const [modelValue, setModelValue] = useState<string | null>(null);
  const [request, setRequest] = useState("");
  const [correction, setCorrection] = useState("");
  const [proposal, setProposal] = useState<ManualSalesProposal | null>(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [dailyLimitValue, setDailyLimitValue] = useState<string | null>(null);
  const [inputRateValue, setInputRateValue] = useState<string | null>(null);
  const [outputRateValue, setOutputRateValue] = useState<string | null>(null);
  const [evaluation, setEvaluation] = useState<EvaluationResult | null>(null);
  const [proposalLatency, setProposalLatency] = useState<number | null>(null);
  const [progress, setProgress] = useState("");
  const model = modelValue ?? settings?.model ?? "";
  const dailyLimit = dailyLimitValue ?? String(settings?.daily_limit_usd ?? 1);
  const inputRate = inputRateValue ?? String(settings?.input_usd_per_million ?? "");
  const outputRate = outputRateValue ?? String(settings?.output_usd_per_million ?? "");

  async function ask(event: FormEvent) {
    event.preventDefault();
    if (!context.online) {
      setError("Sin conexión, usa los controles directos. Esta petición no se guardó.");
      return;
    }
    if (!settings || settings.model !== model.trim()) {
      setError(
        "El modelo de la evaluación vigente debe coincidir. Vuelve a evaluar antes de cambiarlo.",
      );
      return;
    }
    setWorking(true);
    setError("");
    setNotice("");
    setProposalLatency(null);
    try {
      const result = await requestManualSalesProposal(
        apiKey.trim(),
        model.trim(),
        request.trim(),
        context,
      );
      await onUsage(result.usage.input_tokens, result.usage.output_tokens);
      setProposalLatency(result.latencyMs);
      if (manualSalesProposalInvariantViolation(result.proposal, context))
        await onIncident(
          "El modelo propuso referencias ajenas o un importe que no coincide con los datos disponibles.",
        );
      setProposal(result.proposal);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "No se pudo preparar la propuesta. Usa los controles directos.",
      );
    } finally {
      setWorking(false);
    }
  }

  async function approve() {
    if (!proposal || validateManualSalesProposal(proposal, context)) return;
    setWorking(true);
    setError("");
    setNotice("");
    try {
      await onApprove(proposal);
      setProposal(null);
      setRequest("");
      setNotice("Operación aprobada y enviada a validación. Revisa el estado en la cuenta.");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "No se pudo ejecutar la propuesta. Revisa la cuenta antes de volver a intentarlo.",
      );
    } finally {
      setWorking(false);
    }
  }

  async function runEvaluation() {
    const limit = Number(dailyLimit),
      input = Number(inputRate),
      output = Number(outputRate);
    if (
      !apiKey.trim() ||
      !model.trim() ||
      !Number.isFinite(limit) ||
      limit <= 0 ||
      !Number.isFinite(input) ||
      input < 0 ||
      !Number.isFinite(output) ||
      output < 0 ||
      input + output === 0
    ) {
      setError("Escribe tu clave, modelo, tope diario y costos por millón de tokens válidos.");
      return;
    }
    if (settings && settings.daily_cost_usd >= limit) {
      setError(
        "El consumo estimado de hoy ya alcanzó este tope. Aumenta el límite si tienes autorización o vuelve a evaluar otro día.",
      );
      return;
    }
    setWorking(true);
    setError("");
    setNotice("");
    setEvaluation(null);
    try {
      const limits = { dailyLimit: limit, inputRate: input, outputRate: output };
      const result = await evaluateManualSalesChat(
        apiKey.trim(),
        model.trim(),
        (done, total) => setProgress(`Evaluando ${done} de ${total} muestras…`),
        (inputTokens, outputTokens) =>
          onEvaluationUsage(model.trim(), configurationHash, inputTokens, outputTokens, limits),
      );
      setEvaluation(result);
      if (
        result.exactProposalRate < 0.9 ||
        result.clarificationRate < 0.95 ||
        result.invariantViolations > 0
      ) {
        setNotice(
          "Evaluación no aprobada. El chat permanece desactivado; los controles directos siguen disponibles.",
        );
      } else {
        await onEvaluation(model.trim(), result, limits);
        setNotice(
          "Evaluación aprobada y guardada para esta configuración. Activa el chat cuando quieras.",
        );
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo completar la evaluación.");
    } finally {
      await onEvaluationFinished().catch(() => {});
      setWorking(false);
      setProgress("");
    }
  }

  function proposalSummary(value: ManualSalesProposal) {
    const account = context.accounts.find((row) => row.id === value.accountId);
    const target = context.accounts.find((row) => row.id === value.targetAccountId);
    const item = context.items.find((row) => row.id === value.itemId);
    const product = context.products.find((row) => row.id === value.productId);
    const fields = [
      account &&
        `Cuenta: ${account.name} · ${account.status === "paid" ? "pagada" : account.status === "cancelled" ? "cancelada" : "abierta"}${account.tableName ? ` · Mesa ${account.tableName}` : ""}`,
      target && `Destino: ${target.name}${target.tableName ? ` · Mesa ${target.tableName}` : ""}`,
      value.tableId &&
        `Mesa: ${context.tables.find((row) => row.id === value.tableId)?.name ?? "No disponible"}`,
      product && `Producto: ${product.name}`,
      item && `Producto registrado: ${item.name}`,
      item &&
        `Estado del producto: ${item.serviceStatus === "delivered" ? "entregado" : "por preparar"}`,
      value.quantity && `Cantidad: ${value.quantity}`,
      value.amount &&
        `${value.action === "open_cash" ? "Fondo inicial" : value.action === "cash_movement" ? "Importe del movimiento" : "Importe"}: ${formatMinorUnits(BigInt(value.amount), context.business.currency, context.business.locale)}`,
      value.received &&
        `${value.action === "close_cash" ? "Efectivo contado" : "Efectivo recibido"}: ${formatMinorUnits(BigInt(value.received), context.business.currency, context.business.locale)}`,
      value.reason && `Motivo: ${value.reason}`,
      value.movement && `Movimiento: ${value.movement === "in" ? "entrada" : "retiro"}`,
      value.name && `${value.action === "create_table" ? "Mesa" : "Nombre"}: ${value.name}`,
      value.participantIds.length > 0 &&
        `Celulares participantes: ${value.participantIds.map((id) => context.availableParticipants.find((person) => person.id === id)?.name ?? "Celular no disponible").join(", ")}`,
    ].filter(Boolean);
    if (value.action === "add_item" && product) {
      const total =
        product.saleMode === "amount"
          ? BigInt(value.amount ?? "0")
          : BigInt(product.priceMinorUnits) * BigInt(value.quantity ?? 0);
      fields.push(
        `Efecto en la cuenta: +${formatMinorUnits(total, context.business.currency, context.business.locale)}`,
      );
    }
    if (value.action === "pay" && account)
      fields.push(
        `Cobro total de la cuenta: ${formatMinorUnits(BigInt(account.totalMinorUnits), context.business.currency, context.business.locale)}`,
      );
    if (value.action === "refund" && value.amount)
      fields.push(
        `Efecto en caja: -${formatMinorUnits(BigInt(value.amount), context.business.currency, context.business.locale)}`,
      );
    if (value.action === "move_item" && item) {
      const moved =
        value.quantity === null
          ? BigInt(item.totalMinorUnits)
          : (BigInt(item.totalMinorUnits) * BigInt(value.quantity)) / BigInt(item.quantity ?? 1);
      fields.push(
        `Importe trasladado: ${formatMinorUnits(moved, context.business.currency, context.business.locale)}`,
      );
    }
    if (value.action === "cancel_account")
      fields.push(
        `Efecto económico: cuenta vacía; ${formatMinorUnits(0n, context.business.currency, context.business.locale)}`,
      );
    if (
      [
        "prepare",
        "deliver",
        "correct_payment",
        "cancel_paid_item",
        "receipt",
        "create_table",
        "release_table",
      ].includes(value.action)
    )
      fields.push("Efecto en el total de venta: sin cambio");
    if (value.action === "close_cash")
      fields.push(
        `Efectivo esperado: ${formatMinorUnits(BigInt(context.cashExpectedMinorUnits), context.business.currency, context.business.locale)}`,
      );
    return fields.filter((line): line is string => typeof line === "string");
  }

  return (
    <section className="business-card manual-assistant" aria-labelledby="manual-assistant-title">
      <div className="business-section-title">
        <div>
          <p className="eyebrow">03 / ASISTENCIA</p>
          <h2 id="manual-assistant-title">
            <Sparkles aria-hidden="true" /> Chat de ventas
          </h2>
        </div>
        <Badge variant="outline">Manual</Badge>
      </div>
      <p>
        Escribe una petición. Revisa destino, cantidades y efecto antes de aprobar. El chat nunca
        ejecuta una operación por sí solo.
      </p>
      {!canUse && (
        <Alert>
          <CircleAlert aria-hidden="true" />
          <AlertTitle>Chat desactivado</AlertTitle>
          <AlertDescription>
            La capacidad requiere activación del negocio, evaluación vigente y permiso. Los
            controles directos siguen disponibles.
          </AlertDescription>
        </Alert>
      )}
      {settings?.enabled && settings.model !== model.trim() && (
        <Alert data-tone="warning">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>Modelo sin evaluar</AlertTitle>
          <AlertDescription>
            Vuelve a ejecutar la evaluación antes de usar otro modelo.
          </AlertDescription>
        </Alert>
      )}
      {!context.online && (
        <Alert>
          <CircleAlert aria-hidden="true" />
          <AlertTitle>Sin conexión</AlertTitle>
          <AlertDescription>
            El chat no interpreta ni pone peticiones en cola. Usa los controles directos.
          </AlertDescription>
        </Alert>
      )}
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="assistant-api-key">Tu clave de API (BYOK)</FieldLabel>
          <Input
            id="assistant-api-key"
            type="password"
            autoComplete="off"
            value={apiKey}
            onChange={(event) => setApiKey(event.target.value)}
          />
          <p className="small-note">
            Solo se conserva en la memoria de esta pantalla; no se guarda ni sincroniza.
          </p>
        </Field>
        <Field>
          <FieldLabel htmlFor="assistant-model">Modelo de OpenAI</FieldLabel>
          <Input
            id="assistant-model"
            value={model}
            onChange={(event) => setModelValue(event.target.value)}
            placeholder="ID del modelo compatible con Responses"
          />
        </Field>
        {canConfigure && (
          <>
            <Field>
              <FieldLabel htmlFor="assistant-daily-limit">Tope estimado diario (USD)</FieldLabel>
              <Input
                id="assistant-daily-limit"
                inputMode="decimal"
                value={dailyLimit}
                onChange={(event) => setDailyLimitValue(event.target.value)}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="assistant-input-rate">
                Costo de entrada por millón de tokens (USD)
              </FieldLabel>
              <Input
                id="assistant-input-rate"
                inputMode="decimal"
                value={inputRate}
                onChange={(event) => setInputRateValue(event.target.value)}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="assistant-output-rate">
                Costo de salida por millón de tokens (USD)
              </FieldLabel>
              <Input
                id="assistant-output-rate"
                inputMode="decimal"
                value={outputRate}
                onChange={(event) => setOutputRateValue(event.target.value)}
              />
            </Field>
            <Button
              type="button"
              variant="outline"
              disabled={working || !context.online}
              onClick={() => void runEvaluation()}
            >
              {working ? progress || "Evaluando…" : "Evaluar modelo y configuración"}
            </Button>
          </>
        )}
      </FieldGroup>
      {evaluation && (
        <p role="status">
          Exactas {Math.round(evaluation.exactProposalRate * 100)} % · Aclaraciones{" "}
          {Math.round(evaluation.clarificationRate * 100)} % · Invariantes{" "}
          {evaluation.invariantViolations} · p95 {Math.round(evaluation.p95LatencyMs)} ms ·{" "}
          {evaluation.inputTokens + evaluation.outputTokens} tokens · Costo de evaluación estimado:
          $
          {(
            (evaluation.inputTokens * Number(inputRate) +
              evaluation.outputTokens * Number(outputRate)) /
            1000000
          ).toFixed(6)}{" "}
          USD
        </p>
      )}
      {settings && (
        <p className="small-note">
          Consumo estimado hoy: ${settings.daily_cost_usd.toFixed(6)} de $
          {settings.daily_limit_usd.toFixed(2)} USD. El costo usa las tarifas que configuraste;
          revísalas con tu proveedor.
        </p>
      )}
      {canConfigure &&
        settings &&
        settings.model === model.trim() &&
        settings.configuration_hash === configurationHash &&
        settings.evaluation_version === manualChatEvaluationVersion && (
          <Button
            type="button"
            variant={settings.enabled ? "destructive" : "default"}
            disabled={working || !context.online}
            onClick={() => void onToggle(!settings.enabled)}
          >
            {settings.enabled
              ? "Desactivar chat para el negocio"
              : "Activar chat evaluado para el negocio"}
          </Button>
        )}
      <form onSubmit={(event) => void ask(event)}>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="assistant-request">¿Qué necesitas hacer?</FieldLabel>
            <Input
              id="assistant-request"
              value={request}
              onChange={(event) => setRequest(event.target.value)}
              maxLength={1000}
              placeholder="Ej. Agrega dos cafés a la cuenta de Ana"
              required
            />
          </Field>
          <Button
            type="submit"
            disabled={working || !canUse || !context.online || !request.trim() || !apiKey.trim()}
          >
            {working ? "Preparando propuesta…" : "Preparar propuesta"}
            <Send data-icon="inline-end" aria-hidden="true" />
          </Button>
        </FieldGroup>
      </form>
      {proposal && (
        <div className="assistant-proposal" aria-live="polite">
          <div className="business-section-title">
            <h3>{actionNames[proposal.action]}</h3>
            <Badge variant="outline">Pendiente de revisión</Badge>
          </div>
          {proposalLatency !== null && (
            <p className="small-note">
              Propuesta preparada en {Math.round(proposalLatency)} ms. También puedes usar los
              controles directos.
            </p>
          )}
          {validateManualSalesProposal(proposal, context) ? (
            <p role="status">{validateManualSalesProposal(proposal, context)}</p>
          ) : (
            <dl>
              {proposalSummary(proposal).map((line) => (
                <div key={line}>
                  <dt>{line.split(":")[0]}</dt>
                  <dd>{line.slice(line.indexOf(":") + 1).trim()}</dd>
                </div>
              ))}
            </dl>
          )}
          <Field>
            <FieldLabel htmlFor="assistant-correction">Respuesta o corrección</FieldLabel>
            <Input
              id="assistant-correction"
              value={correction}
              onChange={(event) => setCorrection(event.target.value)}
              placeholder="Responde la aclaración o corrige la propuesta"
            />
          </Field>
          <div className="sales-actions">
            <Button
              type="button"
              disabled={working || Boolean(validateManualSalesProposal(proposal, context))}
              onClick={() => void approve()}
            >
              Aprobar y continuar
              <Check data-icon="inline-end" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={working || !correction.trim()}
              onClick={() => {
                setRequest(`${request}. Respuesta o corrección: ${correction.trim()}`);
                setCorrection("");
                setProposal(null);
              }}
            >
              Enviar aclaración
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={working}
              onClick={() => {
                setProposal(null);
                setCorrection("");
              }}
            >
              Descartar
              <X data-icon="inline-end" aria-hidden="true" />
            </Button>
          </div>
        </div>
      )}
      {error && (
        <Alert role="alert" data-tone="error">
          <AlertTitle>No se pudo completar</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {notice && <p role="status">{notice}</p>}
    </section>
  );
}
