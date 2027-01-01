import { useEffect, useState } from "react";
import type { LocalDeviceAuthorization } from "@/devices/local-authorization";
import type { BackendClient } from "@/business/business-types";
import { currencyScale } from "@/business/money";
import { now } from "@/lib/utils";
import { ManualAssistant } from "./manual-assistant-panel";
import type { ManualChatSettings } from "./manual-assistant-panel";
import { hashManualSalesConfiguration, manualChatEvaluationVersion } from "./manual-assistant";
import type { ManualSalesContext, ManualSalesProposal } from "./manual-assistant";
import type { SalesSnapshot } from "./storage";
import {
  ZERO,
  errorOf,
  type Account,
  type Business,
  type BusinessTable,
  type CashRegister,
  type CashSummary,
  type Line,
  type ManualChatEvaluation,
  type PaidAccount,
  type ParticipantDevice,
  type Product,
  type Receipt,
} from "./sales-model";

type LocalPerson = LocalDeviceAuthorization["authorizedUsers"][number];

type SalesView = {
  business: Business | null;
  products: Product[];
  accounts: Account[];
  paidAccounts: PaidAccount[];
  tables: BusinessTable[];
  salesCache: SalesSnapshot | null;
  items: Line[];
  accountId: string;
  receipt: Receipt | null;
  receiptAccountId: string;
  participantDevices: ParticipantDevice[];
  participatingDeviceIds: string[];
  device: string;
  cash: CashRegister | null;
  cashSummary: CashSummary | null;
  isOnline: boolean;
  localPerson: LocalPerson | undefined;
};

type ProposalContext = SalesView & {
  client: BackendClient;
  authorization: LocalDeviceAuthorization | null;
  actorId: string | null;
  pedidosEnabled: boolean;
  configurationHash: string;
  context: ManualSalesContext;
  loadReceipt: (accountId: string) => Promise<void>;
  reload: (businessId: string, deviceId?: string, actorId?: string | null) => Promise<void>;
};

/** What the manual assistant may read about the current sales state. */
function buildManualSalesContext({
  business,
  products,
  accounts,
  paidAccounts,
  tables,
  salesCache,
  items,
  accountId,
  receipt,
  participantDevices,
  participatingDeviceIds,
  device,
  cash,
  cashSummary,
  isOnline,
  localPerson,
}: SalesView): ManualSalesContext {
  const participating = new Set(participatingDeviceIds);
  const manualChatCachedItems = Object.entries({ ...salesCache?.items, [accountId]: items });
  const manualChatOpenItems = manualChatCachedItems.flatMap(([id, rows]) =>
    rows.map((item) => ({
      id: item.serverId ?? item.id,
      accountId: accounts.find((account) => account.id === id)?.serverId ?? id,
      name: item.product_name,
      saleMode: item.sale_mode,
      quantity: item.quantity,
      unitPriceMinorUnits:
        item.unit_price_minor_units ??
        (item.quantity
          ? String(BigInt(item.line_total_minor_units) / BigInt(item.quantity))
          : null),
      totalMinorUnits: item.line_total_minor_units,
      serviceStatus: item.service_status,
      readyQuantity: item.ready_quantity ?? 0,
      deliveredQuantity:
        item.delivered_quantity ?? (item.service_status === "delivered" ? (item.quantity ?? 1) : 0),
    })),
  );
  const manualChatReceiptItems = receipt
    ? receipt.items.map((item) => ({
        id: item.serverId ?? item.id,
        accountId: receipt.account.id,
        name: item.product_name,
        saleMode: item.sale_mode,
        quantity: item.quantity,
        unitPriceMinorUnits:
          item.unit_price_minor_units ??
          (item.quantity
            ? String(BigInt(item.line_total_minor_units) / BigInt(item.quantity))
            : null),
        totalMinorUnits: item.line_total_minor_units,
        serviceStatus: item.service_status,
        readyQuantity: item.ready_quantity ?? 0,
        deliveredQuantity:
          item.delivered_quantity ??
          (item.service_status === "delivered" ? (item.quantity ?? 1) : 0),
      }))
    : [];
  return {
    business: {
      name: business?.name ?? "",
      currency: business?.currency ?? "COP",
      locale: business?.locale ?? "es-CO",
      currencyScale: business ? currencyScale(business.currency, business.locale) : 0,
    },
    accounts: [
      ...accounts.map((account) => ({
        id: account.serverId ?? account.id,
        name: account.name,
        status: account.status ?? "open",
        tableName: tables.find((table) => table.id === account.table_id)?.name ?? null,
        totalMinorUnits: String(
          (salesCache?.items[account.id] ?? (account.id === accountId ? items : [])).reduce(
            (sum, item) => sum + BigInt(item.line_total_minor_units),
            ZERO,
          ),
        ),
        tracksService: account.service_tracking_at_open ?? true,
        payBeforeService: account.payment_timing_at_open === "before_service",
        cashEntryMode: account.cash_entry_mode_at_open,
      })),
      ...paidAccounts.map((account) => {
        const id = account.serverId ?? account.id;
        const receiptAccount = receipt?.account.id === id ? receipt.account : undefined;
        return {
          id,
          name: account.name,
          status: "paid" as const,
          tableName: tables.find((table) => table.id === account.table_id)?.name ?? null,
          totalMinorUnits: String(
            salesCache?.items[account.id]?.reduce(
              (sum, item) => sum + BigInt(item.line_total_minor_units),
              ZERO,
            ) ?? ZERO,
          ),
          tracksService: receiptAccount?.service_tracking_at_open ?? true,
          payBeforeService: receiptAccount?.payment_timing_at_open === "before_service",
          cashEntryMode:
            receiptAccount?.cash_entry_mode_at_open ?? business?.cash_entry_mode ?? "received",
        };
      }),
    ],
    items: [
      ...manualChatOpenItems,
      ...manualChatReceiptItems.filter(
        (item) => !manualChatOpenItems.some((openItem) => openItem.id === item.id),
      ),
    ],
    products: products.map((product) => ({
      id: product.id,
      name: product.name,
      saleMode: product.sale_mode,
      priceMinorUnits: product.price_minor_units,
    })),
    tables: tables.map((table) => ({ id: table.id, name: table.name, status: table.status })),
    permissions: localPerson?.permissions ?? {},
    selectedReceipt: receipt
      ? {
          accountId: receipt.account.id,
          paymentId: receipt.payment.id,
          totalMinorUnits: receipt.payment.total_minor_units,
          items: receipt.items.map((item) => ({
            id: item.serverId ?? item.id,
            name: item.product_name,
            saleMode: item.sale_mode,
            quantity: item.quantity,
            unitPriceMinorUnits:
              item.unit_price_minor_units ??
              (item.quantity
                ? String(BigInt(item.line_total_minor_units) / BigInt(item.quantity))
                : null),
            totalMinorUnits: item.line_total_minor_units,
          })),
          refundedItemIds: receipt.items
            .filter(
              (item) =>
                BigInt(item.line_total_minor_units) <=
                (receipt.refundItems ?? [])
                  .filter(
                    (refund) =>
                      refund.item_id === (item.serverId ?? item.id) || refund.item_id === item.id,
                  )
                  .reduce((sum, refund) => sum + BigInt(refund.amount_minor_units), ZERO),
            )
            .map((item) => item.serverId ?? item.id),
        }
      : null,
    availableParticipants: participantDevices
      .filter((participant) => participating.has(participant.device_id))
      .map((participant) => ({ id: participant.device_id, name: participant.name })),
    currentDeviceId: device,
    cashOpen: Boolean(cash),
    refundMode: business?.refund_mode ?? "disabled",
    online: isOnline,
    cashParticipantActive: Boolean(
      cashSummary?.participants.some(
        (participant) => participant.device_id === device && !participant.finished_at,
      ),
    ),
    cashExpectedMinorUnits: cashSummary?.expected_amount_minor_units ?? "0",
  };
}

/** Re-validates the chat settings and applies one approved proposal through the backend. */
async function executeManualProposal(
  {
    client,
    business,
    authorization,
    actorId,
    isOnline,
    pedidosEnabled,
    configurationHash,
    context,
    accounts,
    paidAccounts,
    products,
    salesCache,
    localPerson,
    device,
    receipt,
    receiptAccountId,
    cash,
    loadReceipt,
    reload,
  }: ProposalContext,
  proposal: ManualSalesProposal,
) {
  if (!client || !business || !authorization || !actorId || !isOnline)
    throw new Error(
      "El chat requiere una sesión autorizada y conexión. No se registró la petición.",
    );
  if (!pedidosEnabled) throw new Error("Pedidos está desactivado.");
  if (authorization.status !== "authorized" || authorization.expiresAt <= now())
    throw new Error("La autorización de este celular venció.");
  const { data: settingsData, error: settingsError } = await client.rpc(
    "get_business_manual_chat_settings",
    { p_business_id: business.id },
  );
  if (settingsError) throw settingsError;
  const activeSettings = (settingsData as ManualChatSettings[])[0];
  if (
    !activeSettings?.enabled ||
    activeSettings.evaluation_version !== manualChatEvaluationVersion ||
    activeSettings.configuration_hash !== configurationHash ||
    activeSettings.daily_cost_usd >= activeSettings.daily_limit_usd
  )
    throw new Error("El chat se desactivó o su configuración cambió. Prepara una propuesta nueva.");
  const account = accounts.find((row) => (row.serverId ?? row.id) === proposal.accountId);
  const accountContext = context.accounts.find((row) => row.id === proposal.accountId);
  const paidAccount = paidAccounts.find((row) => (row.serverId ?? row.id) === proposal.accountId);
  const line = context.items.find((row) => row.id === proposal.itemId);
  const product = products.find((row) => row.id === proposal.productId);
  const requirePermission = (permission: string) => {
    if (!localPerson?.permissions[permission])
      throw new Error(`Esta persona no tiene permiso ${permission}.`);
  };
  const id = crypto.randomUUID(),
    recordedAt = new Date().toISOString();
  const rpc = async (name: string, args: Record<string, unknown>) => {
    const result = await client.rpc(name as never, args as never);
    if (result.error) throw result.error;
    return result.data;
  };
  switch (proposal.action) {
    case "open_account":
      requirePermission("orders.write");
      await rpc("create_business_account", {
        p_operation_id: id,
        p_business_id: business.id,
        p_device_id: device,
        p_actor_id: actorId,
        p_name: proposal.name!,
        p_service_mode: proposal.serviceMode!,
        p_linked_from: null,
        p_table_id: proposal.tableId,
      });
      break;
    case "add_item": {
      requirePermission("orders.write");
      const capacity = salesCache?.capacities?.find((entry) => entry.product_id === product!.id);
      await rpc("add_business_account_item", {
        p_operation_id: id,
        p_business_id: business.id,
        p_device_id: device,
        p_actor_id: actorId,
        p_account_id: account!.serverId ?? account!.id,
        p_product_id: product!.id,
        p_quantity: product!.sale_mode === "quantity" ? proposal.quantity : null,
        p_amount: product!.sale_mode === "amount" ? proposal.amount : null,
        p_delivered: account!.service_tracking_at_open === false,
        p_recipe_id: capacity?.recipe_id ?? null,
        p_recipe_version: capacity?.recipe_version ?? null,
        p_recipe_snapshot_known: capacity !== undefined,
      });
      break;
    }
    case "move_item":
      requirePermission("orders.write");
      await rpc("move_business_account_item", {
        p_operation_id: id,
        p_business_id: business.id,
        p_device_id: device,
        p_actor_id: actorId,
        p_source_item_id: line!.id,
        p_destination_account_id: proposal.targetAccountId!,
        p_quantity: proposal.quantity,
      });
      break;
    case "prepare":
    case "deliver":
      requirePermission("orders.write");
      await rpc(
        proposal.action === "prepare"
          ? "mark_business_item_prepared"
          : "mark_business_item_delivered",
        {
          p_operation_id: id,
          p_business_id: business.id,
          p_device_id: device,
          p_actor_id: actorId,
          p_item_id: line!.id,
          p_quantity: line!.saleMode === "amount" ? null : proposal.quantity,
          p_recorded_at: recordedAt,
        },
      );
      break;
    case "cancel_account":
      requirePermission("orders.write");
      await rpc("cancel_empty_business_account", {
        p_operation_id: id,
        p_business_id: business.id,
        p_device_id: device,
        p_actor_id: actorId,
        p_account_id: account!.serverId ?? account!.id,
        p_reason: proposal.reason!,
      });
      break;
    case "pay": {
      requirePermission("cash.collect");
      const total = BigInt(accountContext!.totalMinorUnits);
      const received = proposal.received ? BigInt(proposal.received) : total;
      if (received < total) throw new Error("El efectivo recibido no cubre el total de la cuenta.");
      await rpc("pay_business_account", {
        p_operation_id: id,
        p_business_id: business.id,
        p_device_id: device,
        p_actor_id: actorId,
        p_account_id: account!.serverId ?? account!.id,
        p_received: received.toString(),
        p_recorded_at: recordedAt,
      });
      await loadReceipt(account!.serverId ?? account!.id);
      break;
    }
    case "receipt":
      await loadReceipt(
        paidAccount?.serverId ?? paidAccount?.id ?? account?.serverId ?? account!.id,
      );
      break;
    case "refund":
      requirePermission("cash.collect");
      if (!receipt || receipt.payment.id !== proposal.paymentId)
        throw new Error("Abre y revisa el recibo correcto antes de reembolsar.");
      await rpc("create_business_refund", {
        p_operation_id: id,
        p_business_id: business.id,
        p_device_id: device,
        p_actor_id: actorId,
        p_payment_id: proposal.paymentId!,
        p_item_id: proposal.itemId,
        p_quantity: proposal.quantity,
        p_reason: proposal.reason!,
        p_recorded_at: recordedAt,
      });
      await loadReceipt(receipt.account.id);
      break;
    case "correct_payment":
      requirePermission("cash.collect");
      await rpc("correct_business_payment", {
        p_operation_id: id,
        p_business_id: business.id,
        p_device_id: device,
        p_actor_id: actorId,
        p_payment_id: proposal.paymentId!,
        p_received: proposal.received!,
        p_reason: proposal.reason!,
        p_recorded_at: recordedAt,
      });
      await loadReceipt(receipt?.account.id ?? receiptAccountId);
      break;
    case "cancel_paid_item":
      requirePermission("cash.collect");
      await rpc("cancel_paid_business_item", {
        p_operation_id: id,
        p_business_id: business.id,
        p_device_id: device,
        p_actor_id: actorId,
        p_item_id: line!.id,
        p_reason: proposal.reason!,
        p_recorded_at: recordedAt,
      });
      await loadReceipt(receipt?.account.id ?? receiptAccountId);
      break;
    case "cash_movement":
      requirePermission("cash.collect");
      if (!cash) throw new Error("Abre caja antes de registrar un movimiento.");
      await rpc("create_business_cash_movement", {
        p_operation_id: id,
        p_business_id: business.id,
        p_register_id: cash.id,
        p_device_id: device,
        p_actor_id: actorId,
        p_direction: proposal.movement!,
        p_amount: proposal.amount!,
        p_reason: proposal.reason!,
        p_recorded_at: recordedAt,
      });
      break;
    case "open_cash":
      requirePermission("cash.open");
      await rpc("open_business_cash", {
        p_operation_id: id,
        p_business_id: business.id,
        p_device_id: device,
        p_actor_id: actorId,
        p_opening_amount: proposal.amount!,
        p_participating_device_ids: proposal.participantIds,
      });
      break;
    case "close_cash":
      requirePermission("cash.open");
      if (!cash) throw new Error("No hay una caja abierta.");
      await rpc("close_business_cash", {
        p_operation_id: id,
        p_business_id: business.id,
        p_device_id: device,
        p_actor_id: actorId,
        p_counted_amount: proposal.received!,
        p_lost_device_reason: proposal.reason,
      });
      break;
    case "create_table":
      requirePermission("tables.write");
      await rpc("create_business_table", { p_business_id: business.id, p_name: proposal.name! });
      break;
    case "release_table":
      requirePermission("tables.write");
      await rpc("release_business_table", {
        p_business_id: business.id,
        p_table_id: proposal.tableId!,
      });
      break;
    case "clarify":
      throw new Error("Responde la aclaración antes de aprobar.");
  }
  await reload(business.id, device, actorId);
}

export function SalesManualChat(
  props: SalesView & {
    client: BackendClient;
    authorization: LocalDeviceAuthorization;
    actorId: string | null;
    pedidosEnabled: boolean;
    onError: (message: string) => void;
    loadReceipt: (accountId: string) => Promise<void>;
    reload: (businessId: string, deviceId?: string, actorId?: string | null) => Promise<void>;
  },
) {
  const {
    client,
    business,
    products,
    isOnline,
    localPerson,
    authorization,
    pedidosEnabled,
    onError,
  } = props;
  const [loadedChatSettings, setManualChatSettings] = useState<ManualChatSettings | null>(null);
  const [hashed, setHashed] = useState("");
  const manualChatConfigSource = business
    ? JSON.stringify({
        name: business.name,
        currency: business.currency,
        locale: business.locale,
        cashEntryMode: business.cash_entry_mode,
        modules: [...business.enabled_modules].sort(),
        serviceModes: [
          business.counter_payment_timing,
          business.takeout_payment_timing,
          business.counter_service_tracking,
          business.takeout_service_tracking,
        ],
        refundMode: business.refund_mode,
        products: products.map((product) => [
          product.id,
          product.name,
          product.sale_mode,
          product.price_minor_units,
        ]),
      })
    : "";
  useEffect(() => {
    if (!manualChatConfigSource) return;
    void hashManualSalesConfiguration(JSON.parse(manualChatConfigSource)).then(setHashed);
  }, [manualChatConfigSource]);
  const manualChatConfigurationHash = manualChatConfigSource ? hashed : "";
  const manualChatBusinessId = business?.id;
  const mayUseManualChat = !!(
    localPerson?.permissions["orders.write"] || localPerson?.permissions["business.configure"]
  );
  const canLoadChatSettings = !!(client && manualChatBusinessId && isOnline && mayUseManualChat);
  const manualChatSettings = canLoadChatSettings ? loadedChatSettings : null;
  useEffect(() => {
    if (!client || !manualChatBusinessId || !canLoadChatSettings) return;
    let ignore = false;
    void client
      .rpc("get_business_manual_chat_settings", { p_business_id: manualChatBusinessId })
      .then(({ data, error: settingsError }) => {
        if (ignore) return;
        if (settingsError) {
          onError(errorOf(settingsError));
          return;
        }
        setManualChatSettings((data as ManualChatSettings[])[0] ?? null);
      });
    return () => {
      ignore = true;
    };
  }, [client, manualChatBusinessId, canLoadChatSettings, onError]);

  const manualChatContext = buildManualSalesContext(props);
  const approve = (proposal: ManualSalesProposal) =>
    executeManualProposal(
      { ...props, configurationHash: manualChatConfigurationHash, context: manualChatContext },
      proposal,
    );

  async function refreshManualChatSettings() {
    if (!client || !business) return;
    const { data, error } = await client.rpc("get_business_manual_chat_settings", {
      p_business_id: business.id,
    });
    if (error) throw error;
    setManualChatSettings((data as ManualChatSettings[])[0] ?? null);
  }
  async function saveManualChatEvaluation(
    model: string,
    result: ManualChatEvaluation,
    limits: { dailyLimit: number; inputRate: number; outputRate: number },
  ) {
    if (!client || !business || !manualChatConfigurationHash)
      throw new Error("Espera a que cargue la configuración del negocio.");
    const { error } = await client.rpc("save_business_manual_chat_evaluation", {
      p_business_id: business.id,
      p_model: model,
      p_evaluation_version: manualChatEvaluationVersion,
      p_configuration_hash: manualChatConfigurationHash,
      p_exact_proposal_rate: result.exactProposalRate,
      p_clarification_rate: result.clarificationRate,
      p_invariant_violations: result.invariantViolations,
      p_daily_limit_usd: limits.dailyLimit,
      p_input_usd_per_million: limits.inputRate,
      p_output_usd_per_million: limits.outputRate,
    });
    if (error) throw error;
    await refreshManualChatSettings();
  }
  async function recordManualChatEvaluationUsage(
    model: string,
    configurationHash: string,
    inputTokens: number,
    outputTokens: number,
    limits: { dailyLimit: number; inputRate: number; outputRate: number },
  ) {
    if (!client || !business)
      throw new Error("Negocio no disponible para registrar el costo de evaluación.");
    const { data, error } = await client.rpc("record_business_manual_chat_evaluation_usage", {
      p_business_id: business.id,
      p_model: model,
      p_configuration_hash: configurationHash,
      p_daily_limit_usd: limits.dailyLimit,
      p_input_usd_per_million: limits.inputRate,
      p_output_usd_per_million: limits.outputRate,
      p_input_tokens: inputTokens,
      p_output_tokens: outputTokens,
    });
    if (error) throw error;
    return data;
  }
  async function toggleManualChat(enabled: boolean) {
    if (!client || !business || !manualChatConfigurationHash)
      throw new Error("Configuración no disponible.");
    const { error } = await client.rpc("set_business_manual_chat_enabled", {
      p_business_id: business.id,
      p_enabled: enabled,
      p_evaluation_version: manualChatEvaluationVersion,
      p_configuration_hash: manualChatConfigurationHash,
    });
    if (error) throw error;
    await refreshManualChatSettings();
  }
  async function recordManualChatUsage(inputTokens: number, outputTokens: number) {
    if (!client || !business || !manualChatSettings || !manualChatConfigurationHash)
      throw new Error("El chat no está activado para esta configuración.");
    const { error } = await client.rpc("record_business_manual_chat_usage", {
      p_business_id: business.id,
      p_model: manualChatSettings.model,
      p_evaluation_version: manualChatEvaluationVersion,
      p_configuration_hash: manualChatConfigurationHash,
      p_input_tokens: inputTokens,
      p_output_tokens: outputTokens,
    });
    if (error) {
      await refreshManualChatSettings();
      throw error;
    }
    await refreshManualChatSettings();
    const { data } = await client.rpc("get_business_manual_chat_settings", {
      p_business_id: business.id,
    });
    const latest = (data as ManualChatSettings[])[0];
    if (!latest?.enabled || latest.daily_cost_usd >= latest.daily_limit_usd)
      throw new Error(
        "Se alcanzó el tope diario. La propuesta se descartó; los controles directos siguen disponibles.",
      );
  }
  async function reportManualChatIncident(reason: string) {
    if (!client || !business) return;
    const { error } = await client.rpc("report_business_manual_chat_incident", {
      p_business_id: business.id,
      p_reason: reason,
    });
    if (error) throw error;
    await refreshManualChatSettings();
  }

  if (!pedidosEnabled || !business) return null;
  return (
    <ManualAssistant
      key={business.id}
      context={manualChatContext}
      settings={manualChatSettings}
      configurationHash={manualChatConfigurationHash}
      canConfigure={Boolean(localPerson?.permissions["business.configure"])}
      canUse={Boolean(
        isOnline &&
        manualChatSettings?.enabled &&
        manualChatSettings.daily_cost_usd < manualChatSettings.daily_limit_usd &&
        manualChatSettings.evaluation_version === manualChatEvaluationVersion &&
        manualChatSettings.configuration_hash === manualChatConfigurationHash &&
        localPerson?.permissions["orders.write"] &&
        authorization.status === "authorized",
      )}
      onEvaluation={saveManualChatEvaluation}
      onEvaluationUsage={recordManualChatEvaluationUsage}
      onEvaluationFinished={refreshManualChatSettings}
      onToggle={toggleManualChat}
      onUsage={recordManualChatUsage}
      onIncident={reportManualChatIncident}
      onApprove={approve}
    />
  );
}
