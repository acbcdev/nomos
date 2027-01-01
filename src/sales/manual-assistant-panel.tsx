import { Card, CardEyebrow, CardHeader } from "@/components/ui/card";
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
import { attempt } from "@/lib/utils";

// React Compiler cannot lower BigInt literals inside components.
const ZERO = 0n;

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

function proposalSummary(value: ManualSalesProposal, context: ManualSalesContext) {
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
      `Efecto económico: cuenta vacía; ${formatMinorUnits(ZERO, context.business.currency, context.business.locale)}`,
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

type Limits = { dailyLimit: number; inputRate: number; outputRate: number };
type Run = (fallback: string, action: () => Promise<string | void>) => Promise<void>;

function limitsError(apiKey: string, model: string, { dailyLimit, inputRate, outputRate }: Limits) {
  const valid =
    apiKey.trim() &&
    model.trim() &&
    Number.isFinite(dailyLimit) &&
    dailyLimit > 0 &&
    Number.isFinite(inputRate) &&
    inputRate >= 0 &&
    Number.isFinite(outputRate) &&
    outputRate >= 0 &&
    inputRate + outputRate > 0;
  return valid
    ? ""
    : "Escribe tu clave, modelo, tope diario y costos por millón de tokens válidos.";
}

function isEvaluated(settings: ManualChatSettings | null, model: string, hash: string) {
  return Boolean(
    settings &&
    settings.model === model.trim() &&
    settings.configuration_hash === hash &&
    settings.evaluation_version === manualChatEvaluationVersion,
  );
}

function evaluationPassed(result: EvaluationResult) {
  return (
    result.exactProposalRate >= 0.9 &&
    result.clarificationRate >= 0.95 &&
    result.invariantViolations === 0
  );
}

function limitDefaults(settings: ManualChatSettings | null) {
  if (!settings) return { dailyLimit: "1", inputRate: "", outputRate: "" };
  return {
    dailyLimit: String(settings.daily_limit_usd),
    inputRate: String(settings.input_usd_per_million),
    outputRate: String(settings.output_usd_per_million),
  };
}

function EvaluationSummary({
  evaluation,
  inputRate,
  outputRate,
}: {
  evaluation: EvaluationResult;
  inputRate: string;
  outputRate: string;
}) {
  const cost =
    (evaluation.inputTokens * Number(inputRate) + evaluation.outputTokens * Number(outputRate)) /
    1000000;
  return (
    <p role="status">
      Exactas {Math.round(evaluation.exactProposalRate * 100)} % · Aclaraciones{" "}
      {Math.round(evaluation.clarificationRate * 100)} % · Invariantes{" "}
      {evaluation.invariantViolations} · p95 {Math.round(evaluation.p95LatencyMs)} ms ·{" "}
      {evaluation.inputTokens + evaluation.outputTokens} tokens · Costo de evaluación estimado: $
      {cost.toFixed(6)} USD
    </p>
  );
}

function AssistantAlerts({
  canUse,
  modelChanged,
  online,
}: {
  canUse: boolean;
  modelChanged: boolean;
  online: boolean;
}) {
  return (
    <>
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
      {modelChanged && (
        <Alert data-tone="warning">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>Modelo sin evaluar</AlertTitle>
          <AlertDescription>
            Vuelve a ejecutar la evaluación antes de usar otro modelo.
          </AlertDescription>
        </Alert>
      )}
      {!online && (
        <Alert>
          <CircleAlert aria-hidden="true" />
          <AlertTitle>Sin conexión</AlertTitle>
          <AlertDescription>
            El chat no interpreta ni pone peticiones en cola. Usa los controles directos.
          </AlertDescription>
        </Alert>
      )}
    </>
  );
}

function EvaluationPanel({
  apiKey,
  model,
  settings,
  configurationHash,
  online,
  working,
  run,
  onError,
  onEvaluation,
  onEvaluationUsage,
  onEvaluationFinished,
  onToggle,
}: {
  apiKey: string;
  model: string;
  settings: ManualChatSettings | null;
  configurationHash: string;
  online: boolean;
  working: boolean;
  run: Run;
  onError: (message: string) => void;
  onEvaluation: Props["onEvaluation"];
  onEvaluationUsage: Props["onEvaluationUsage"];
  onEvaluationFinished: Props["onEvaluationFinished"];
  onToggle: Props["onToggle"];
}) {
  const [dailyLimitValue, setDailyLimitValue] = useState<string | null>(null);
  const [inputRateValue, setInputRateValue] = useState<string | null>(null);
  const [outputRateValue, setOutputRateValue] = useState<string | null>(null);
  const [evaluation, setEvaluation] = useState<EvaluationResult | null>(null);
  const [progress, setProgress] = useState("");
  const defaults = limitDefaults(settings);
  const dailyLimit = dailyLimitValue ?? defaults.dailyLimit;
  const inputRate = inputRateValue ?? defaults.inputRate;
  const outputRate = outputRateValue ?? defaults.outputRate;
  const evaluated = isEvaluated(settings, model, configurationHash);

  function runEvaluation() {
    const limits = {
      dailyLimit: Number(dailyLimit),
      inputRate: Number(inputRate),
      outputRate: Number(outputRate),
    };
    const invalid = limitsError(apiKey, model, limits);
    if (invalid) return onError(invalid);
    if (settings && settings.daily_cost_usd >= limits.dailyLimit)
      return onError(
        "El consumo estimado de hoy ya alcanzó este tope. Aumenta el límite si tienes autorización o vuelve a evaluar otro día.",
      );
    setEvaluation(null);
    void run("No se pudo completar la evaluación.", async () => {
      let notice = "";
      const failure = await attempt(async () => {
        const result = await evaluateManualSalesChat(
          apiKey.trim(),
          model.trim(),
          (done, total) => setProgress(`Evaluando ${done} de ${total} muestras…`),
          (inputTokens, outputTokens) =>
            onEvaluationUsage(model.trim(), configurationHash, inputTokens, outputTokens, limits),
        );
        setEvaluation(result);
        if (!evaluationPassed(result)) {
          notice =
            "Evaluación no aprobada. El chat permanece desactivado; los controles directos siguen disponibles.";
          return;
        }
        await onEvaluation(model.trim(), result, limits);
        notice =
          "Evaluación aprobada y guardada para esta configuración. Activa el chat cuando quieras.";
      });
      await onEvaluationFinished().catch(() => {});
      setProgress("");
      if (failure) throw failure.cause;
      return notice;
    });
  }

  return (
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
      <Button type="button" variant="outline" disabled={working || !online} onClick={runEvaluation}>
        {working ? progress || "Evaluando…" : "Evaluar modelo y configuración"}
      </Button>
      {evaluation && (
        <EvaluationSummary evaluation={evaluation} inputRate={inputRate} outputRate={outputRate} />
      )}
      {evaluated && (
        <Button
          type="button"
          variant={settings?.enabled ? "destructive" : "default"}
          disabled={working || !online}
          onClick={() => void onToggle(!settings?.enabled)}
        >
          {settings?.enabled
            ? "Desactivar chat para el negocio"
            : "Activar chat evaluado para el negocio"}
        </Button>
      )}
    </>
  );
}

function ProposalCard({
  proposal,
  latency,
  context,
  working,
  onApprove,
  onClarify,
  onDiscard,
}: {
  proposal: ManualSalesProposal;
  latency: number | null;
  context: ManualSalesContext;
  working: boolean;
  onApprove: () => void;
  onClarify: (correction: string) => void;
  onDiscard: () => void;
}) {
  const [correction, setCorrection] = useState("");
  const invalid = validateManualSalesProposal(proposal, context);
  return (
    <div
      className="grid gap-3.5 rounded-2xl border border-border bg-card p-4 [&_dd]:m-0 [&_dd]:[overflow-wrap:anywhere] [&_dl]:m-0 [&_dl]:grid [&_dl]:gap-2 [&_dl_div]:grid [&_dl_div]:grid-cols-[minmax(110px,0.7fr)_minmax(0,1.3fr)] [&_dl_div]:gap-3 [&_dl_div]:border-b [&_dl_div]:border-border [&_dl_div]:pb-2 [&_dt]:font-semibold [&_h3]:m-0"
      aria-live="polite"
    >
      <CardHeader>
        <h3>{actionNames[proposal.action]}</h3>
        <Badge variant="outline">Pendiente de revisión</Badge>
      </CardHeader>
      {latency !== null && (
        <p>
          Propuesta preparada en {Math.round(latency)} ms. También puedes usar los controles
          directos.
        </p>
      )}
      {invalid ? (
        <p role="status">{invalid}</p>
      ) : (
        <dl>
          {proposalSummary(proposal, context).map((line) => (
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
      <div className="flex flex-wrap gap-2.5">
        <Button type="button" disabled={working || Boolean(invalid)} onClick={onApprove}>
          Aprobar y continuar
          <Check data-icon="inline-end" aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={working || !correction.trim()}
          onClick={() => onClarify(correction.trim())}
        >
          Enviar aclaración
        </Button>
        <Button type="button" variant="outline" disabled={working} onClick={onDiscard}>
          Descartar
          <X data-icon="inline-end" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}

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
  const [proposal, setProposal] = useState<ManualSalesProposal | null>(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [proposalLatency, setProposalLatency] = useState<number | null>(null);
  const model = modelValue ?? settings?.model ?? "";
  const modelChanged = settings?.model !== model.trim();
  const canAsk = canUse && context.online && Boolean(request.trim() && apiKey.trim());

  const run: Run = async (fallback, action) => {
    setWorking(true);
    setError("");
    setNotice("");
    const failure = await attempt(async () => setNotice((await action()) ?? ""));
    if (failure) setError(failure.cause instanceof Error ? failure.cause.message : fallback);
    setWorking(false);
  };

  function ask(event: FormEvent) {
    event.preventDefault();
    if (!context.online)
      return setError("Sin conexión, usa los controles directos. Esta petición no se guardó.");
    if (modelChanged)
      return setError(
        "El modelo de la evaluación vigente debe coincidir. Vuelve a evaluar antes de cambiarlo.",
      );
    setProposalLatency(null);
    void run("No se pudo preparar la propuesta. Usa los controles directos.", async () => {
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
    });
  }

  function approve() {
    if (!proposal || validateManualSalesProposal(proposal, context)) return;
    void run(
      "No se pudo ejecutar la propuesta. Revisa la cuenta antes de volver a intentarlo.",
      async () => {
        await onApprove(proposal);
        setProposal(null);
        setRequest("");
        return "Operación aprobada y enviada a validación. Revisa el estado en la cuenta.";
      },
    );
  }
  return (
    <Card aria-labelledby="manual-assistant-title">
      <CardHeader>
        <div>
          <CardEyebrow>03 / ASISTENCIA</CardEyebrow>
          <h2 id="manual-assistant-title">
            <Sparkles aria-hidden="true" /> Chat de ventas
          </h2>
        </div>
        <Badge variant="outline">Manual</Badge>
      </CardHeader>
      <p>
        Escribe una petición. Revisa destino, cantidades y efecto antes de aprobar. El chat nunca
        ejecuta una operación por sí solo.
      </p>
      <AssistantAlerts
        canUse={canUse}
        modelChanged={Boolean(settings?.enabled) && modelChanged}
        online={context.online}
      />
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
          <p>Solo se conserva en la memoria de esta pantalla; no se guarda ni sincroniza.</p>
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
          <EvaluationPanel
            apiKey={apiKey}
            model={model}
            settings={settings}
            configurationHash={configurationHash}
            online={context.online}
            working={working}
            run={run}
            onError={setError}
            onEvaluation={onEvaluation}
            onEvaluationUsage={onEvaluationUsage}
            onEvaluationFinished={onEvaluationFinished}
            onToggle={onToggle}
          />
        )}
      </FieldGroup>
      {settings && (
        <p>
          Consumo estimado hoy: ${settings.daily_cost_usd.toFixed(6)} de $
          {settings.daily_limit_usd.toFixed(2)} USD. El costo usa las tarifas que configuraste;
          revísalas con tu proveedor.
        </p>
      )}
      <form onSubmit={ask}>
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
          <Button type="submit" disabled={working || !canAsk}>
            {working ? "Preparando propuesta…" : "Preparar propuesta"}
            <Send data-icon="inline-end" aria-hidden="true" />
          </Button>
        </FieldGroup>
      </form>
      {proposal && (
        <ProposalCard
          key={JSON.stringify(proposal)}
          proposal={proposal}
          latency={proposalLatency}
          context={context}
          working={working}
          onApprove={approve}
          onClarify={(correction) => {
            setRequest(`${request}. Respuesta o corrección: ${correction}`);
            setProposal(null);
          }}
          onDiscard={() => setProposal(null)}
        />
      )}
      {error && (
        <Alert role="alert" data-tone="error">
          <AlertTitle>No se pudo completar</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {notice && <p role="status">{notice}</p>}
    </Card>
  );
}
