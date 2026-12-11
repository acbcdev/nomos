import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";
import type { Session } from "@supabase/supabase-js";
import { Banknote, LayoutGrid, Plus, ReceiptText, ShoppingBag } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { createBackendClient, getSessionOrCreateAnonymous } from "@/backend/client";
import {
  currencyScale,
  decimalSeparator as localeDecimalSeparator,
  formatMinorUnits,
  parseMinorUnits,
} from "@/business/money";
import { BusinessFrame } from "@/business/BusinessFrame";
import type { BusinessNavigationKey } from "@/business/business-navigation-links";
import { getLocalActiveUser, readLocalAuthorizations } from "@/devices/local-auth";
import type { LocalDeviceAuthorization } from "@/devices/local-auth";
import { refreshDeviceAuthorization } from "@/devices/refresh-authorization";
import { salesStorage } from "./storage";
import { SalesTables } from "./SalesTables";
import { describeSalesTables } from "./table-views";
import type {
  SaleReceipt,
  SaleTable,
  SaleTransfer,
  SalesCapacity,
  SalesOperation,
  SalesSnapshot,
} from "./storage";
import { allocateTransfer } from "./allocation";
import { ManualAssistant } from "./ManualAssistant";
import type { ManualChatSettings } from "./ManualAssistant";
import { hashManualSalesConfiguration, manualChatEvaluationVersion } from "./manual-assistant";
import type { evaluateManualSalesChat } from "./manual-assistant";
import type { ManualSalesContext, ManualSalesProposal } from "./manual-assistant";
import "./sales.css";
import { attempt, now } from "@/lib/utils";
import { useOnline } from "@/lib/use-online";

// React Compiler cannot lower BigInt literals inside components.
const ZERO = 0n;

type ManualChatEvaluation = Awaited<ReturnType<typeof evaluateManualSalesChat>>;

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const client = url && key ? createBackendClient(url, key) : null;
type CashEntryMode = "exact" | "received";
type Business = {
  id: string;
  name: string;
  currency: string;
  locale: string;
  enabled_modules: string[];
  cash_entry_mode: CashEntryMode;
  counter_payment_timing: "before_service" | "after_service";
  takeout_payment_timing: "before_service" | "after_service";
  refund_mode: "disabled" | "total_only" | "total_and_items";
  counter_service_tracking: boolean;
  takeout_service_tracking: boolean;
};
type Product = {
  id: string;
  name: string;
  price_minor_units: string;
  sale_mode: "quantity" | "amount";
};
type Account = {
  id: string;
  name: string;
  service_mode: "counter" | "takeout";
  cash_entry_mode_at_open: CashEntryMode;
  payment_timing_at_open?: "before_service" | "after_service";
  service_tracking_at_open?: boolean;
  status?: "open" | "paid" | "cancelled";
  table_id?: string | null;
  service_status?: string;
  linked_from?: string | null;
  created_at: string;
  serverId?: string;
};
type PaidAccount = {
  id: string;
  name: string;
  paid_at: string;
  table_id?: string | null;
  serverId?: string;
};
type BusinessTable = SaleTable;
type Line = {
  id: string;
  product_id?: string;
  product_name: string;
  sale_mode: string;
  quantity: number | null;
  unit_price_minor_units?: string;
  line_total_minor_units: string;
  service_status: string;
  ready_quantity?: number;
  delivered_quantity?: number;
  created_device_id?: string | null;
  serverId?: string;
};
type CashRegister = {
  id: string;
  business_id: string;
  opening_amount_minor_units: string;
  opened_at: string;
  participating_device_ids: string[];
  closed_at: string | null;
  expected_amount_minor_units: string | null;
  counted_amount_minor_units: string | null;
  difference_minor_units: string | null;
  review_status: string;
  unresolved_device_ids: string[];
  closure_review_reason: string | null;
  status: string;
};
type ParticipantDevice = { device_id: string; name: string; expires_at: string };
type CashSummary = {
  register: CashRegister;
  expected_amount_minor_units: string;
  time_review_pending: boolean;
  refund_review_pending: boolean;
  participants: Array<{
    device_id: string;
    name: string | null;
    finished_at: string | null;
    status: string | null;
  }>;
  movements: Array<{
    direction: "in" | "out";
    amount_minor_units: string;
    reason: string;
    created_at: string;
    recorded_at: string;
    created_by: string;
    device_id: string;
    actor: string;
    permission: string;
  }>;
};
type PendingCashReview = {
  register_id: string;
  closed_at: string;
  expected_amount_minor_units: string;
  counted_amount_minor_units: string;
  difference_minor_units: string;
  unresolved_device_ids: string[];
  reason: string;
};
type CashReviewHistory = {
  register_id: string;
  outcome: string;
  reason: string;
  reviewed_by: string;
  permission: string;
  reviewed_at: string;
};
type TimeReview = {
  source: string;
  operation_id: string;
  recorded_at: string;
  received_at: string;
  operational_day: string;
  actor: string;
  device_id: string;
};
type TimeReviewHistory = {
  source: string;
  operation_id: string;
  previous_recorded_at: string;
  corrected_recorded_at: string | null;
  decision: string;
  reason: string;
  permission: string;
  reviewed_by: string;
  reviewed_at: string;
};
type RefundReview = {
  payment_id: string;
  account_name: string;
  refunds: Array<{
    operation_id: string;
    refund_id: string;
    amount_minor_units: string;
    reason: string;
    device_id: string;
    actor: string;
    recorded_at: string;
    received_at: string;
    excluded_as_duplicate: boolean;
  }>;
  outcome: string | null;
  reason: string | null;
};
type RefundReviewHistory = {
  payment_id: string;
  outcome: string;
  duplicate_refund_id: string | null;
  reason: string;
  reviewed_by: string;
  permission: string;
  reviewed_at: string;
};
type AccountPaymentConflict = {
  operation_id: string;
  account_id: string;
  account_name: string;
  table_id: string | null;
  payment_id: string;
  account_total_minor_units: string;
  received_minor_units: string;
  device_id: string;
  actor: string;
  created_at: string;
  status: "pending" | "resolved";
  outcome: "duplicate" | "two_collections" | null;
  reason: string | null;
};
type UnverifiedOperationReview = {
  operation_id: string;
  device_id: string;
  device_name: string | null;
  actor: string;
  source: string;
  payload: Record<string, string | number | boolean | null>;
  recorded_at: string;
  received_at: string;
  status: string;
  review_reason: string | null;
};
type UnverifiedOperationHistory = {
  operation_id: string;
  source: string;
  decision: string;
  reason: string;
  reviewed_by: string;
  permission: string;
  reviewed_at: string;
};
type Receipt = SaleReceipt;

function itemFullyRefunded(receipt: Receipt, itemId: string) {
  const refunded = (receipt.refundItems ?? [])
    .filter((refund) => refund.item_id === itemId)
    .reduce((sum, refund) => sum + BigInt(refund.amount_minor_units), ZERO);
  const line = receipt.items.find((item) => item.id === itemId);
  return refunded >= BigInt(line?.line_total_minor_units ?? "0");
}
function getDeviceId() {
  let id = localStorage.getItem("nomos-sync-device-id");
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem("nomos-sync-device-id", id);
  }
  return id;
}
function errorOf(cause: unknown) {
  return cause instanceof Error
    ? cause.message
    : cause && typeof cause === "object" && "message" in cause && typeof cause.message === "string"
      ? cause.message
      : "No se pudo completar la operación.";
}
type UnverifiedCorrectionField = {
  key: string;
  label: string;
  type: "text" | "number" | "select";
  options?: Array<{ value: string; label: string }>;
};
const unverifiedCorrectionFields: Record<string, UnverifiedCorrectionField[]> = {
  account: [
    { key: "name", label: "Nombre de cuenta", type: "text" },
    {
      key: "serviceMode",
      label: "Tipo de atención",
      type: "select",
      options: [
        { value: "counter", label: "Mostrador" },
        { value: "takeout", label: "Para llevar" },
      ],
    },
  ],
  item: [
    { key: "quantity", label: "Cantidad", type: "number" },
    { key: "amount", label: "Importe en unidades menores", type: "number" },
    {
      key: "delivered",
      label: "Entregado",
      type: "select",
      options: [
        { value: "true", label: "Sí" },
        { value: "false", label: "No" },
      ],
    },
  ],
  payment: [{ key: "received", label: "Efectivo recibido en unidades menores", type: "number" }],
  cancel: [{ key: "reason", label: "Motivo de cancelación", type: "text" }],
  refund: [
    { key: "quantity", label: "Cantidad devuelta", type: "number" },
    { key: "reason", label: "Motivo del reembolso", type: "text" },
  ],
  correction: [
    { key: "received", label: "Efectivo recibido corregido en unidades menores", type: "number" },
    { key: "reason", label: "Motivo de corrección", type: "text" },
  ],
  cancel_item: [{ key: "reason", label: "Motivo de cancelación", type: "text" }],
  cash_movement: [
    {
      key: "direction",
      label: "Dirección",
      type: "select",
      options: [
        { value: "in", label: "Entrada" },
        { value: "out", label: "Salida" },
      ],
    },
    { key: "amount", label: "Importe en unidades menores", type: "number" },
    { key: "reason", label: "Concepto", type: "text" },
  ],
};
const unverifiedFieldLabels: Record<string, string> = {
  localAccountId: "Cuenta local",
  serverAccountId: "Cuenta en servidor",
  linkedFrom: "Cuenta vinculada",
  productId: "Producto",
  localItemId: "Producto local",
  serverItemId: "Producto en servidor",
  paymentId: "Cobro",
  registerId: "Caja",
  quantity: "Cantidad",
  amount: "Importe en unidades menores",
  received: "Efectivo recibido en unidades menores",
  reason: "Motivo",
  name: "Nombre de cuenta",
  serviceMode: "Tipo de atención",
  delivered: "Entregado",
  direction: "Dirección",
};

function minorUnitsInput(value: bigint, scale: number, decimal: string) {
  const digits = value.toString().padStart(scale + 1, "0");
  return scale ? `${digits.slice(0, -scale)}${decimal}${digits.slice(-scale)}` : digits;
}

export function Sales() {
  useRegisterSW();
  const [activeSalesLink, setActiveSalesLink] = useState<BusinessNavigationKey>(
    window.location.hash === "#mesas" ? "mesas" : "pedidos",
  );
  const [session, setSession] = useState<Session | null>(null);
  const [business, setBusiness] = useState<Business | null>(null);
  const [authorization, setAuthorization] = useState<LocalDeviceAuthorization | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [paidAccounts, setPaidAccounts] = useState<PaidAccount[]>([]);
  const [tables, setTables] = useState<BusinessTable[]>([]);
  const [salesCache, setSalesCache] = useState<SalesSnapshot | null>(null);
  const [items, setItems] = useState<Line[]>([]);
  const [cash, setCash] = useState<CashRegister | null>(null);
  const [cashSummary, setCashSummary] = useState<CashSummary | null>(null);
  const [pendingCashReviews, setPendingCashReviews] = useState<PendingCashReview[]>([]);
  const [cashReviewHistory, setCashReviewHistory] = useState<CashReviewHistory[]>([]);
  const [timeReviews, setTimeReviews] = useState<TimeReview[]>([]);
  const [timeReviewHistory, setTimeReviewHistory] = useState<TimeReviewHistory[]>([]);
  const [refundReviews, setRefundReviews] = useState<RefundReview[]>([]);
  const [refundReviewHistory, setRefundReviewHistory] = useState<RefundReviewHistory[]>([]);
  const [accountPaymentConflicts, setAccountPaymentConflicts] = useState<AccountPaymentConflict[]>(
    [],
  );
  const [accountPaymentConflictReasons, setAccountPaymentConflictReasons] = useState<
    Record<string, string>
  >({});
  const [unverifiedReviews, setUnverifiedReviews] = useState<UnverifiedOperationReview[]>([]);
  const [unverifiedReviewHistory, setUnverifiedReviewHistory] = useState<
    UnverifiedOperationHistory[]
  >([]);
  const [unverifiedReviewReasons, setUnverifiedReviewReasons] = useState<Record<string, string>>(
    {},
  );
  const [unverifiedCorrectionValues, setUnverifiedCorrectionValues] = useState<
    Record<string, Record<string, string>>
  >({});
  const [reviewQueueRevision, setReviewQueueRevision] = useState(0);
  const [reviewTimes, setReviewTimes] = useState<Record<string, string>>({});
  const [timeReviewReason, setTimeReviewReason] = useState("");
  const [refundReviewReason, setRefundReviewReason] = useState("");
  const [participantDevices, setParticipantDevices] = useState<ParticipantDevice[]>([]);
  const [participatingDeviceIds, setParticipatingDeviceIds] = useState<string[]>([]);
  const [accountId, setAccountId] = useState("");
  const accountIdRef = useRef(accountId);
  useEffect(() => {
    accountIdRef.current = accountId;
  }, [accountId]);
  const [accountName, setAccountName] = useState("Mostrador");
  const [tableName, setTableName] = useState("");
  const [selectedTableId, setSelectedTableId] = useState("");
  const [transferDestinationId, setTransferDestinationId] = useState("");
  const [transferItemId, setTransferItemId] = useState("");
  const [transferQuantity, setTransferQuantity] = useState("1");
  const [serviceMode, setServiceMode] = useState<"counter" | "takeout">("counter");
  const [lineServiceStatus, setLineServiceStatus] = useState<"delivered" | "pending">("delivered");
  const [cancelReason, setCancelReason] = useState("");
  const [linkedFrom, setLinkedFrom] = useState<string | null>(null);
  const [openingAmount, setOpeningAmount] = useState("");
  const [movementDirection, setMovementDirection] = useState<"in" | "out">("out");
  const [movementAmount, setMovementAmount] = useState("");
  const [movementReason, setMovementReason] = useState("");
  const [countedAmount, setCountedAmount] = useState("");
  const [lostDeviceReason, setLostDeviceReason] = useState("");
  const [cashReviewReason, setCashReviewReason] = useState("");
  const [selectedProduct, setSelectedProduct] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [serviceQuantity, setServiceQuantity] = useState("1");
  const [amount, setAmount] = useState("");
  const [received, setReceived] = useState("");
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [receiptAccountId, setReceiptAccountId] = useState("");
  const [manualChatSettings, setManualChatSettings] = useState<ManualChatSettings | null>(null);
  const [manualChatConfigurationHash, setManualChatConfigurationHash] = useState("");
  const [refundItemId, setRefundItemId] = useState("");
  const [refundQuantity, setRefundQuantity] = useState("1");
  const [refundReason, setRefundReason] = useState("");
  const [correctionReceived, setCorrectionReceived] = useState("");
  const [correctionReason, setCorrectionReason] = useState("");
  const [cancelItemId, setCancelItemId] = useState("");
  const [cancelItemReason, setCancelItemReason] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [working, setWorking] = useState(false);
  const isOnline = useOnline();
  const [pendingSalesCount, setPendingSalesCount] = useState(0);
  const [device] = useState(getDeviceId);
  useEffect(() => {
    const updateActiveLink = () =>
      setActiveSalesLink(window.location.hash === "#mesas" ? "mesas" : "pedidos");
    window.addEventListener("hashchange", updateActiveLink);
    return () => window.removeEventListener("hashchange", updateActiveLink);
  }, []);
  const actorId = authorization ? getLocalActiveUser(authorization.businessId) : null;
  const selected = products.find((product) => product.id === selectedProduct);
  const selectedCapacity = salesCache?.capacities?.find(
    (capacity) => capacity.product_id === selectedProduct,
  );
  const accountHasOtherDeviceControlledSales = items.some(
    (item) =>
      item.created_device_id &&
      item.created_device_id !== device &&
      salesCache?.capacities?.some((capacity) => capacity.product_id === item.product_id),
  );
  const selectedAccount = accounts.find((account) => account.id === accountId);
  const cashEntryMode =
    selectedAccount?.cash_entry_mode_at_open ?? business?.cash_entry_mode ?? "received";
  const paymentTiming =
    selectedAccount?.payment_timing_at_open ??
    ((selectedAccount?.service_mode ?? serviceMode) === "counter"
      ? business?.counter_payment_timing
      : business?.takeout_payment_timing) ??
    "before_service";
  const localPerson = authorization?.authorizedUsers.find((person) => person.id === actorId);
  const receiptRefundReview = receipt
    ? refundReviewHistory.find((entry) => entry.payment_id === receipt.payment.id)
    : undefined;
  const offlineAllowed = () =>
    Boolean(
      authorization?.status === "authorized" &&
      authorization.expiresAt > now() &&
      localPerson?.permissions["orders.write"],
    );
  const pedidosEnabled = business?.enabled_modules.includes("pedidos") ?? false;
  function requirePedidosEnabled() {
    if (pedidosEnabled) return true;
    setError(
      "Pedidos está desactivado. Los datos se conservan para consulta y no se admiten operaciones nuevas.",
    );
    return false;
  }

  async function saveSalesCache(update: Partial<SalesSnapshot>) {
    if (!business) return;
    const current = salesCache ??
      (await salesStorage.readSnapshot(business.id)) ?? {
        businessId: business.id,
        cash,
        products,
        tables,
        accounts,
        paidAccounts,
        items: {},
        transfers: [],
        accountIds: {},
        paymentIds: {},
        receipts: {},
      };
    const next = {
      ...current,
      ...update,
      businessId: business.id,
      tables: update.tables ?? current.tables ?? tables,
      transfers: update.transfers ?? current.transfers ?? [],
    };
    await salesStorage.writeSnapshot(next);
    setSalesCache(next);
  }

  async function queueSalesOperation(
    kind: SalesOperation["kind"],
    payload: SalesOperation["payload"],
  ) {
    if (!business || !actorId) return null;
    const operationId = crypto.randomUUID();
    await salesStorage.enqueue({
      operationId,
      businessId: business.id,
      deviceId: device,
      authorizationId: authorization?.authorizationId,
      actorId,
      kind,
      payload,
      createdAt: new Date().toISOString(),
      status: "pending",
    });
    setPendingSalesCount((count) => count + 1);
    return operationId;
  }
  const decimalSeparator = business ? localeDecimalSeparator(business.locale) : ",";
  const total = useMemo(
    () => items.reduce((sum, item) => sum + BigInt(item.line_total_minor_units), ZERO),
    [items],
  );
  const totalLabel = business ? formatMinorUnits(total, business.currency, business.locale) : "";
  const exactPaymentInput = business
    ? minorUnitsInput(total, currencyScale(business.currency, business.locale), decimalSeparator)
    : "";

  const reload = useCallback(
    async (businessId: string, currentDeviceId?: string, currentActorId?: string | null) => {
      if (!client) return;
      const [
        cashResult,
        accountResult,
        productResult,
        paidResult,
        tableResult,
        transferResult,
        capacityResult,
      ] = await Promise.all([
        client.rpc("get_open_business_cash", { p_business_id: businessId }),
        client.rpc("list_business_accounts", { p_business_id: businessId }),
        client
          .from("business_products")
          .select("id,name,price_minor_units,sale_mode")
          .eq("business_id", businessId)
          .eq("active", true)
          .order("name"),
        client.rpc("list_business_paid_accounts", { p_business_id: businessId }),
        client.rpc("list_business_tables", { p_business_id: businessId }),
        client.rpc("list_business_account_item_transfers", { p_business_id: businessId }),
        currentDeviceId && currentActorId
          ? client.rpc("list_business_inventory_sales_capacity", {
              p_business_id: businessId,
              p_device_id: currentDeviceId,
              p_actor_id: currentActorId,
            })
          : Promise.resolve({ data: null, error: null }),
      ]);
      if (cashResult.error) throw cashResult.error;
      if (accountResult.error) throw accountResult.error;
      if (productResult.error) throw productResult.error;
      if (paidResult.error) throw paidResult.error;
      if (tableResult.error) throw tableResult.error;
      if (transferResult.error) throw transferResult.error;
      if (capacityResult.error && capacityResult.error.code !== "42501") throw capacityResult.error;
      setCash(cashResult.data[0] ?? null);
      setProducts(productResult.data as Product[]);
      setTables(tableResult.data as BusinessTable[]);
      const summaryResult =
        currentDeviceId && currentActorId
          ? await client.rpc("get_business_cash_summary", {
              p_business_id: businessId,
              p_device_id: currentDeviceId,
              p_actor_id: currentActorId,
            })
          : null;
      if (summaryResult?.error && summaryResult.error.code !== "42501") throw summaryResult.error;
      setCashSummary(
        summaryResult?.error
          ? null
          : ((summaryResult?.data as unknown as CashSummary | null) ?? null),
      );
      setPaidAccounts(paidResult.data as PaidAccount[]);
      const [existingSnapshot, unsettledOperations] = await Promise.all([
        salesStorage.readSnapshot(businessId),
        salesStorage
          .all(businessId)
          .then((operations) => operations.filter((operation) => operation.status !== "sent")),
      ]);
      const localAccountIds = new Set(
        unsettledOperations
          .filter((operation) => operation.kind === "account")
          .map((operation) => String(operation.payload.localAccountId ?? "")),
      );
      const localAccounts = (existingSnapshot?.accounts ?? []).filter(
        (account) =>
          localAccountIds.has(account.id) &&
          !(
            account.serverId &&
            accountResult.data.some((serverAccount) => serverAccount.id === account.serverId)
          ),
      );
      const mergedAccounts = [
        ...(accountResult.data as Account[]).map((account) => ({
          ...account,
          serverId: account.id,
        })),
        ...localAccounts,
      ];
      const accountItems = await Promise.all(
        (accountResult.data as Account[]).map(async (account) => {
          const result = await client.rpc("list_business_account_items", {
            p_account_id: account.id,
          });
          if (result.error) throw result.error;
          return [
            account.id,
            (result.data as Line[]).map((item) => ({ ...item, serverId: item.id })),
          ] as const;
        }),
      );
      const preservedItems = Object.fromEntries(
        Object.entries(existingSnapshot?.items ?? {}).filter(([localAccountId]) =>
          localAccountIds.has(localAccountId),
        ),
      );
      const snapshot: SalesSnapshot = {
        businessId,
        cash: cashResult.data[0] ?? null,
        accounts: mergedAccounts,
        products: productResult.data as Product[],
        capacities: capacityResult.error
          ? existingSnapshot?.capacities
          : ((capacityResult.data as SalesCapacity[] | null) ?? existingSnapshot?.capacities ?? []),
        tables: tableResult.data as BusinessTable[],
        paidAccounts: (paidResult.data as PaidAccount[]).map((account) => ({
          ...account,
          serverId: account.id,
        })),
        items: { ...preservedItems, ...Object.fromEntries(accountItems) },
        transfers: transferResult.data as SaleTransfer[],
        accountIds: {
          ...(existingSnapshot?.accountIds ?? {}),
          ...Object.fromEntries(
            (accountResult.data as Account[]).map((account) => [account.id, account.id]),
          ),
        },
        paymentIds: { ...(existingSnapshot?.paymentIds ?? {}) },
        receipts: { ...(existingSnapshot?.receipts ?? {}) },
      };
      setAccounts(mergedAccounts);
      await salesStorage.writeSnapshot(snapshot);
      setSalesCache(snapshot);
      setItems(snapshot.items[accountIdRef.current] ?? []);
      setPendingSalesCount((await salesStorage.pending(businessId)).length);
      setAccountId((current) =>
        current && !accountResult.data.some((item) => item.id === current) ? "" : current,
      );
    },
    [],
  );

  const loadOfflineSales = useCallback(async () => {
    const current = (await readLocalAuthorizations()).find((item) => item.deviceId === device);
    if (!current) return;
    const businessSnapshot = current.snapshot.business as Business | undefined;
    if (!businessSnapshot) return;
    const cached = await salesStorage.readSnapshot(current.businessId);
    const preparedSnapshot = current.snapshot as {
      openCash?: CashRegister | null;
      catalog?: Product[];
      tables?: BusinessTable[];
      openAccounts?: Array<Account & { items?: Line[] }>;
    };
    const snapshot: SalesSnapshot = cached ?? {
      businessId: current.businessId,
      cash: preparedSnapshot.openCash ?? null,
      products: preparedSnapshot.catalog ?? [],
      tables: preparedSnapshot.tables ?? [],
      accounts: preparedSnapshot.openAccounts ?? [],
      paidAccounts: [],
      items: Object.fromEntries(
        (preparedSnapshot.openAccounts ?? []).map((account) => [account.id, account.items ?? []]),
      ),
      transfers: [],
      accountIds: Object.fromEntries(
        (preparedSnapshot.openAccounts ?? []).map((account) => [account.id, account.id]),
      ),
      paymentIds: {},
      receipts: {},
    };
    setBusiness(businessSnapshot);
    setAuthorization(current);
    setCash(snapshot.cash as CashRegister | null);
    setAccounts(snapshot.accounts);
    setProducts(snapshot.products);
    setTables(snapshot.tables ?? []);
    setPaidAccounts(snapshot.paidAccounts);
    setSalesCache({
      ...snapshot,
      tables: snapshot.tables ?? [],
      transfers: snapshot.transfers ?? [],
    });
    setPendingSalesCount((await salesStorage.pending(current.businessId)).length);
    const localReceipt = Object.entries(snapshot.receipts ?? {}).sort(([, a], [, b]) =>
      b.paidAt.localeCompare(a.paidAt),
    )[0];
    if (localReceipt) {
      setReceipt(localReceipt[1]);
      setReceiptAccountId(localReceipt[0]);
    }
    setNotice("Sin conexión. Los cambios nuevos quedarán pendientes en este celular.");
  }, [device]);

  useEffect(() => {
    if (!client) return;
    let alive = true;
    void getSessionOrCreateAnonymous(client)
      .then(async (session) => {
        if (!alive) return;
        setSession(session);
        if (!session) {
          await loadOfflineSales();
          return;
        }
        const membership = await client
          .from("business_members")
          .select("business_id")
          .eq("user_id", session.user.id)
          .limit(1)
          .maybeSingle();
        if (membership.error) throw membership.error;
        if (!membership.data) {
          await loadOfflineSales();
          return;
        }
        const profile = await client
          .from("test_businesses")
          .select(
            "id,name,currency,locale,enabled_modules,cash_entry_mode,counter_payment_timing,takeout_payment_timing,refund_mode,counter_service_tracking,takeout_service_tracking",
          )
          .eq("id", membership.data.business_id)
          .single();
        if (profile.error) throw profile.error;
        const authorizations = await readLocalAuthorizations();
        const current =
          authorizations.find(
            (item) => item.businessId === profile.data.id && item.deviceId === device,
          ) ?? null;
        const [devicesResult] = await Promise.all([
          client.rpc("list_cash_participant_devices", { p_business_id: profile.data.id }),
          reload(
            profile.data.id,
            device,
            current ? (getLocalActiveUser(current.businessId) ?? null) : null,
          ),
        ]);
        if (devicesResult.error) throw devicesResult.error;
        if (alive) {
          setBusiness(profile.data);
          setAuthorization(current);
          setParticipantDevices(devicesResult.data as ParticipantDevice[]);
          setParticipatingDeviceIds(devicesResult.data.map((item) => item.device_id));
        }
      })
      .catch((cause: unknown) => {
        if (alive) void loadOfflineSales().catch(() => setError(errorOf(cause)));
      });
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => {
      alive = false;
      subscription.unsubscribe();
    };
  }, [device, loadOfflineSales, reload]);

  useEffect(() => {
    if (
      !client ||
      !business ||
      !actorId ||
      !isOnline ||
      !localPerson?.permissions["operations.review"]
    )
      return;
    let alive = true;
    void Promise.all([
      client.rpc("list_business_time_review_queue", { p_business_id: business.id }),
      client.rpc("list_business_operation_time_review_history", { p_business_id: business.id }),
      client.rpc("list_business_refund_review_queue", { p_business_id: business.id }),
      client.rpc("list_business_refund_review_history", { p_business_id: business.id }),
      client.rpc("list_business_unverified_operations", { p_business_id: business.id }),
      client.rpc("list_business_unverified_operation_history", { p_business_id: business.id }),
    ])
      .then(([queue, history, refundQueue, refundHistory, unverified, unverifiedHistory]) => {
        if (queue.error) throw queue.error;
        if (history.error) throw history.error;
        if (refundQueue.error) throw refundQueue.error;
        if (refundHistory.error) throw refundHistory.error;
        if (unverified.error) throw unverified.error;
        if (unverifiedHistory.error) throw unverifiedHistory.error;
        if (alive) {
          setTimeReviews(queue.data as TimeReview[]);
          setTimeReviewHistory(history.data as TimeReviewHistory[]);
          setRefundReviews(refundQueue.data as RefundReview[]);
          setRefundReviewHistory(refundHistory.data as RefundReviewHistory[]);
          setUnverifiedReviews(unverified.data as unknown as UnverifiedOperationReview[]);
          setUnverifiedReviewHistory(unverifiedHistory.data as UnverifiedOperationHistory[]);
          setCashSummary((current) =>
            current
              ? {
                  ...current,
                  time_review_pending: queue.data.length > 0,
                  refund_review_pending: refundQueue.data.length > 0,
                }
              : current,
          );
        }
      })
      .catch((cause: unknown) => {
        if (alive) setError(errorOf(cause));
      });
    return () => {
      alive = false;
    };
  }, [
    business,
    actorId,
    isOnline,
    pendingSalesCount,
    reviewQueueRevision,
    localPerson?.permissions,
  ]);

  useEffect(() => {
    if (
      !client ||
      !business ||
      !actorId ||
      !isOnline ||
      (!localPerson?.permissions["cash.open"] && !localPerson?.permissions["operations.review"])
    )
      return;
    let alive = true;
    void Promise.all([
      client.rpc("list_business_pending_cash_reviews", { p_business_id: business.id }),
      localPerson.permissions["operations.review"]
        ? client.rpc("list_business_cash_review_history", { p_business_id: business.id })
        : Promise.resolve({ data: [], error: null }),
    ])
      .then(([pending, history]) => {
        if (pending.error) throw pending.error;
        if (history.error) throw history.error;
        if (alive) {
          setPendingCashReviews(pending.data as PendingCashReview[]);
          setCashReviewHistory(history.data as CashReviewHistory[]);
        }
      })
      .catch((cause: unknown) => {
        if (alive) setError(errorOf(cause));
      });
    return () => {
      alive = false;
    };
  }, [business, actorId, isOnline, reviewQueueRevision, localPerson?.permissions]);

  useEffect(() => {
    if (
      !client ||
      !business ||
      !actorId ||
      !isOnline ||
      !localPerson?.permissions["operations.review"]
    )
      return;
    let alive = true;
    void (async () => {
      const failure = await attempt(async () => {
        const { data, error } = await client.rpc("list_business_account_payment_conflicts", {
          p_business_id: business.id,
        });
        if (error) throw error;
        if (alive) setAccountPaymentConflicts(data as AccountPaymentConflict[]);
      });
      if (failure) {
        if (alive) setError(errorOf(failure.cause));
      }
    })();
    return () => {
      alive = false;
    };
  }, [business, actorId, isOnline, reviewQueueRevision, localPerson?.permissions]);

  async function syncSales() {
    if (!client || !business || !authorization || !actorId || !isOnline || !session) {
      setError("La sincronización manual necesita conexión y una sesión válida.");
      return;
    }
    setWorking(true);
    setError("");
    let currentAuthorization = authorization;
    try {
      const refreshed = await refreshDeviceAuthorization(client, authorization);
      if (refreshed) {
        currentAuthorization = refreshed;
        setAuthorization(refreshed);
      }
    } catch (cause) {
      setWorking(false);
      setError(`Sincronización detenida: ${errorOf(cause)}`);
      return;
    }
    const syncFailure = await attempt(async () => {
      const [pending, snapshot] = await Promise.all([
        salesStorage.pending(business.id),
        salesStorage.readSnapshot(business.id),
      ]);
      let nextSnapshot = snapshot;
      for (const operation of pending) {
        let payload = operation.payload;
        const accountId = String(payload.localAccountId ?? "");
        let failure: Error | null = null;
        let paymentConflictRecorded = false;
        const reviewSource =
          operation.kind === "move_item"
            ? "item"
            : operation.kind === "prepared"
              ? "delivery"
              : operation.kind;
        const reviewCheck = await client.rpc("submit_business_operation_for_review", {
          p_business_id: business.id,
          p_operation_id: operation.operationId,
          p_device_id: operation.deviceId,
          p_actor_id: operation.actorId,
          p_source: reviewSource,
          p_payload: payload as unknown as import("@/backend/database.types").Json,
          p_recorded_at: operation.createdAt,
          p_authorization_id: operation.authorizationId ?? authorization?.authorizationId ?? null,
        });
        if (reviewCheck.error) failure = reviewCheck.error;
        const review = reviewCheck.data?.[0];
        if (!failure && review?.review_required) {
          if (review.status === "pending") {
            await salesStorage.updateOperation(operation.operationId, { status: "review" });
            setReviewQueueRevision((current) => current + 1);
            continue;
          }
          if (review.status === "rejected") {
            await salesStorage.updateOperation(operation.operationId, { status: "rejected" });
            setReviewQueueRevision((current) => current + 1);
            continue;
          }
          if (review.status === "applied") {
            await salesStorage.updateOperation(operation.operationId, { status: "sent" });
            continue;
          }
          if (review.status === "accepted" || review.status === "corrected") {
            if (
              currentAuthorization.status !== "authorized" ||
              currentAuthorization.expiresAt <= Date.now()
            ) {
              await salesStorage.updateOperation(operation.operationId, {
                status: "review",
                error:
                  "Vuelve a preparar este celular para aplicar la operación conservada dentro de su vigencia.",
              });
              setReviewQueueRevision((current) => current + 1);
              continue;
            }
            if (operation.deviceId !== device || operation.actorId !== actorId) {
              failure = new Error(
                "La operación aprobada debe sincronizarse desde el celular original.",
              );
            } else if (
              !review.approved_payload ||
              typeof review.approved_payload !== "object" ||
              Array.isArray(review.approved_payload)
            ) {
              failure = new Error("La operación aprobada no contiene datos válidos.");
            } else {
              payload = review.approved_payload as Record<string, string | number | boolean | null>;
              await salesStorage.updateOperation(operation.operationId, { payload });
            }
          }
        }
        if (failure) {
          await salesStorage.updateOperation(operation.operationId, {
            status: "failed",
            error: failure.message,
          });
          throw failure;
        }
        if (operation.kind === "cash_movement") {
          const { error } = await client.rpc("create_business_cash_movement", {
            p_operation_id: operation.operationId,
            p_business_id: business.id,
            p_register_id: String(payload.registerId),
            p_device_id: operation.deviceId,
            p_actor_id: operation.actorId,
            p_direction: String(payload.direction),
            p_amount: String(payload.amount),
            p_reason: String(payload.reason),
            p_recorded_at: operation.createdAt,
          });
          if (error) failure = error;
        } else if (operation.kind === "account") {
          const linked = payload.linkedFrom
            ? nextSnapshot?.paidAccounts.find(
                (item) =>
                  item.id === String(payload.linkedFrom) ||
                  item.serverId === String(payload.linkedFrom),
              )
            : null;
          const { data, error } = await client.rpc("create_business_account", {
            p_operation_id: operation.operationId,
            p_business_id: business.id,
            p_device_id: operation.deviceId,
            p_actor_id: operation.actorId,
            p_name: String(payload.name),
            p_service_mode: String(payload.serviceMode),
            p_linked_from:
              linked?.serverId ?? (payload.linkedFrom ? String(payload.linkedFrom) : null),
            p_table_id: payload.tableId ? String(payload.tableId) : null,
          });
          if (error) failure = error;
          else if (nextSnapshot) {
            nextSnapshot = {
              ...nextSnapshot,
              accounts: nextSnapshot.accounts.map((account) =>
                account.id === accountId ? { ...account, serverId: data.id } : account,
              ),
              accountIds: { ...nextSnapshot.accountIds, [accountId]: data.id },
              paidAccounts: nextSnapshot.paidAccounts.map((account) =>
                account.id === accountId ? { ...account, serverId: data.id } : account,
              ),
            };
            await salesStorage.writeSnapshot(nextSnapshot);
          }
        } else {
          const account =
            nextSnapshot?.accounts.find((candidate) => candidate.id === accountId) ??
            nextSnapshot?.paidAccounts.find((candidate) => candidate.id === accountId);
          const serverAccountId = String(
            payload.serverAccountId ??
              account?.serverId ??
              nextSnapshot?.accountIds?.[accountId] ??
              "",
          );
          if (!serverAccountId) failure = new Error("La cuenta anterior aún no está sincronizada.");
          else if (operation.kind === "move_item") {
            const destinationLocalAccountId = String(payload.destinationLocalAccountId ?? "");
            const sourceItem = Object.values(nextSnapshot?.items ?? {})
              .flat()
              .find((candidate) => candidate.id === String(payload.localItemId));
            const destinationAccount = nextSnapshot?.accounts.find(
              (candidate) => candidate.id === destinationLocalAccountId,
            );
            const destinationServerId =
              destinationAccount?.serverId ??
              nextSnapshot?.accountIds?.[destinationLocalAccountId] ??
              "";
            if (!sourceItem?.serverId || !destinationServerId)
              failure = new Error(
                "Sincroniza primero la cuenta y el producto que se van a separar.",
              );
            else {
              const { error } = await client.rpc("move_business_account_item", {
                p_operation_id: operation.operationId,
                p_business_id: business.id,
                p_device_id: operation.deviceId,
                p_actor_id: operation.actorId,
                p_source_item_id: sourceItem.serverId,
                p_destination_account_id: destinationServerId,
                p_quantity: payload.quantity === null ? null : Number(payload.quantity),
              });
              if (error) failure = error;
            }
          } else if (operation.kind === "item") {
            if (typeof payload.recipeSnapshotKnown !== "boolean")
              failure = new Error(
                "Esta venta no conserva la captura de receta que conocía el celular; requiere revisión manual.",
              );
            else {
              const { data, error } = await client.rpc("add_business_account_item", {
                p_operation_id: operation.operationId,
                p_business_id: business.id,
                p_device_id: operation.deviceId,
                p_actor_id: operation.actorId,
                p_account_id: serverAccountId,
                p_product_id: String(payload.productId),
                p_quantity: payload.quantity === null ? null : Number(payload.quantity),
                p_amount: payload.amount === null ? null : String(payload.amount),
                p_delivered: Boolean(payload.delivered),
                p_recipe_id: payload.recipeId ? String(payload.recipeId) : null,
                p_recipe_version:
                  payload.recipeVersion === null || payload.recipeVersion === undefined
                    ? null
                    : Number(payload.recipeVersion),
                p_recipe_snapshot_known: payload.recipeSnapshotKnown,
              });
              if (error) failure = error;
              else if (nextSnapshot) {
                nextSnapshot = {
                  ...nextSnapshot,
                  items: {
                    ...nextSnapshot.items,
                    [accountId]: (nextSnapshot.items[accountId] ?? []).map((item) =>
                      item.id === operation.operationId ? { ...item, serverId: data.id } : item,
                    ),
                  },
                };
                await salesStorage.writeSnapshot(nextSnapshot);
              }
            }
          } else if (operation.kind === "delivery" || operation.kind === "prepared") {
            const item = nextSnapshot?.items[accountId]?.find(
              (candidate) => candidate.id === String(payload.localItemId),
            );
            if (!item?.serverId)
              failure = new Error("El producto anterior aún no está sincronizado.");
            else {
              const rpc =
                operation.kind === "prepared"
                  ? "mark_business_item_prepared"
                  : "mark_business_item_delivered";
              const { error } = await client.rpc(rpc, {
                p_operation_id: operation.operationId,
                p_business_id: business.id,
                p_device_id: operation.deviceId,
                p_actor_id: operation.actorId,
                p_item_id: item.serverId,
                p_quantity: payload.quantity === null ? null : Number(payload.quantity),
                p_recorded_at: operation.createdAt,
              });
              if (error) failure = error;
            }
          } else if (operation.kind === "cancel") {
            const { error } = await client.rpc("cancel_empty_business_account", {
              p_operation_id: operation.operationId,
              p_business_id: business.id,
              p_device_id: operation.deviceId,
              p_actor_id: operation.actorId,
              p_account_id: serverAccountId,
              p_reason: String(payload.reason),
            });
            if (error) failure = error;
          } else if (operation.kind === "refund") {
            const paymentId = String(
              payload.paymentId ?? nextSnapshot?.paymentIds?.[accountId] ?? "",
            );
            if (!paymentId) failure = new Error("El cobro original aún no está sincronizado.");
            else {
              const localItemId = payload.localItemId ? String(payload.localItemId) : null;
              const item = localItemId
                ? Object.values(nextSnapshot?.items ?? {})
                    .flat()
                    .find(
                      (candidate) =>
                        candidate.id === localItemId || candidate.serverId === localItemId,
                    )
                : null;
              const serverItemId = String(payload.serverItemId ?? item?.serverId ?? "") || null;
              if (localItemId && !serverItemId)
                failure = new Error("El producto original aún no está sincronizado.");
              else {
                const { error } = await client.rpc("create_business_refund", {
                  p_operation_id: operation.operationId,
                  p_business_id: business.id,
                  p_device_id: operation.deviceId,
                  p_actor_id: operation.actorId,
                  p_payment_id: paymentId,
                  p_item_id: serverItemId,
                  p_quantity: payload.quantity === null ? null : Number(payload.quantity),
                  p_reason: String(payload.reason),
                  p_recorded_at: operation.createdAt,
                });
                if (error) failure = error;
                else {
                  const { data: receiptData, error: receiptError } = await client.rpc(
                    "get_business_receipt",
                    { p_account_id: String(payload.serverAccountId ?? serverAccountId) },
                  );
                  if (receiptError) failure = receiptError;
                  else if (nextSnapshot) {
                    const parsed = receiptData as unknown as Receipt;
                    nextSnapshot = {
                      ...nextSnapshot,
                      receipts: {
                        ...nextSnapshot.receipts,
                        [accountId]: { ...parsed, syncStatus: "sent" },
                      },
                    };
                    await salesStorage.writeSnapshot(nextSnapshot);
                    setReceipt({ ...parsed, syncStatus: "sent" });
                  }
                }
              }
            }
          } else if (operation.kind === "correction") {
            const paymentId = nextSnapshot?.paymentIds?.[accountId];
            if (!paymentId) failure = new Error("El cobro original aún no está sincronizado.");
            else {
              const { error } = await client.rpc("correct_business_payment", {
                p_operation_id: operation.operationId,
                p_business_id: business.id,
                p_device_id: operation.deviceId,
                p_actor_id: operation.actorId,
                p_payment_id: paymentId,
                p_received: String(payload.received),
                p_reason: String(payload.reason),
                p_recorded_at: operation.createdAt,
              });
              if (error) failure = error;
              else {
                const { data: receiptData, error: receiptError } = await client.rpc(
                  "get_business_receipt",
                  { p_account_id: serverAccountId },
                );
                if (receiptError) failure = receiptError;
                else if (nextSnapshot) {
                  const parsed = receiptData as unknown as Receipt;
                  nextSnapshot = {
                    ...nextSnapshot,
                    receipts: {
                      ...nextSnapshot.receipts,
                      [accountId]: { ...parsed, syncStatus: "sent" },
                    },
                  };
                  await salesStorage.writeSnapshot(nextSnapshot);
                  setReceipt({ ...parsed, syncStatus: "sent" });
                }
              }
            }
          } else if (operation.kind === "cancel_item") {
            const localItemId = String(payload.localItemId);
            const item = Object.values(nextSnapshot?.items ?? {})
              .flat()
              .find(
                (candidate) => candidate.id === localItemId || candidate.serverId === localItemId,
              );
            if (!item?.serverId)
              failure = new Error("El producto pagado aún no está sincronizado.");
            else {
              const { error } = await client.rpc("cancel_paid_business_item", {
                p_operation_id: operation.operationId,
                p_business_id: business.id,
                p_device_id: operation.deviceId,
                p_actor_id: operation.actorId,
                p_item_id: item.serverId,
                p_reason: String(payload.reason),
                p_recorded_at: operation.createdAt,
              });
              if (error) failure = error;
              else {
                const { data: receiptData, error: receiptError } = await client.rpc(
                  "get_business_receipt",
                  { p_account_id: serverAccountId },
                );
                if (receiptError) failure = receiptError;
                else if (nextSnapshot) {
                  const parsed = receiptData as unknown as Receipt;
                  nextSnapshot = {
                    ...nextSnapshot,
                    receipts: {
                      ...nextSnapshot.receipts,
                      [accountId]: { ...parsed, syncStatus: "sent" },
                    },
                  };
                  await salesStorage.writeSnapshot(nextSnapshot);
                  setReceipt({ ...parsed, syncStatus: "sent" });
                }
              }
            }
          } else {
            const { data: paymentData, error } = await client.rpc("pay_business_account", {
              p_operation_id: operation.operationId,
              p_business_id: business.id,
              p_device_id: operation.deviceId,
              p_actor_id: operation.actorId,
              p_account_id: serverAccountId,
              p_received: String(payload.received),
              p_recorded_at: operation.createdAt,
            });
            if (error) {
              failure = error;
              const conflict = await client.rpc("record_business_account_payment_conflict", {
                p_operation_id: operation.operationId,
                p_business_id: business.id,
                p_device_id: operation.deviceId,
                p_actor_id: operation.actorId,
                p_account_id: serverAccountId,
                p_received: String(payload.received),
              });
              if (!conflict.error) {
                paymentConflictRecorded = true;
                await salesStorage.updateOperation(operation.operationId, {
                  status: "review",
                  error: "Cobro de esta cuenta en conflicto: requiere conciliación.",
                });
                setReviewQueueRevision((current) => current + 1);
              }
            } else {
              const { data: receiptData, error: receiptError } = await client.rpc(
                "get_business_receipt",
                { p_account_id: serverAccountId },
              );
              if (receiptError) failure = receiptError;
              else if (nextSnapshot && account) {
                const parsed = receiptData as unknown as Receipt;
                const paid = nextSnapshot.paidAccounts.filter((item) => item.id !== accountId);
                nextSnapshot = {
                  ...nextSnapshot,
                  paidAccounts: [
                    {
                      id: accountId,
                      serverId: serverAccountId,
                      name: account.name,
                      paid_at: parsed.paidAt,
                    },
                    ...paid,
                  ],
                  paymentIds: { ...nextSnapshot.paymentIds, [accountId]: paymentData.id },
                  receipts: {
                    ...nextSnapshot.receipts,
                    [accountId]: { ...parsed, syncStatus: "sent" },
                  },
                };
                await salesStorage.writeSnapshot(nextSnapshot);
                setReceipt({ ...parsed, syncStatus: "sent" });
                setReceiptAccountId(serverAccountId);
              }
            }
          }
        }
        if (paymentConflictRecorded) continue;
        if (failure) {
          await salesStorage.updateOperation(operation.operationId, {
            status: "failed",
            error: failure.message,
          });
          throw failure;
        }
        if (
          review?.review_required &&
          (review.status === "accepted" || review.status === "corrected")
        ) {
          const { error: reviewCompleteError } = await client.rpc(
            "complete_business_unverified_operation",
            {
              p_business_id: business.id,
              p_operation_id: operation.operationId,
              p_reason: "Aplicada tras sincronización manual del celular original",
            },
          );
          if (reviewCompleteError) {
            await salesStorage.updateOperation(operation.operationId, {
              status: "failed",
              error: reviewCompleteError.message,
            });
            throw reviewCompleteError;
          }
          setReviewQueueRevision((current) => current + 1);
        }
        await salesStorage.updateOperation(operation.operationId, {
          status: "sent",
          error: undefined,
        });
      }
      await reload(business.id, device, actorId);
      setReviewQueueRevision((current) => current + 1);
      setNotice(
        "Sincronización manual terminada. Las operaciones enviadas conservan sus identificadores para reintentos seguros.",
      );
    });
    if (syncFailure) {
      setError(`Sincronización detenida: ${errorOf(syncFailure.cause)}`);
    }
    setWorking(false);
    setPendingSalesCount((await salesStorage.pending(business.id)).length);
  }

  useEffect(() => {
    if (!client || !business || !accountId || !isOnline || !selectedAccount?.serverId) return;
    let ignore = false;
    void (async () => {
      const { data, error: loadError } = await client.rpc("list_business_account_items", {
        p_account_id: accountId,
      });
      if (loadError) throw loadError;
      if (!ignore) setItems((data as Line[]).map((item) => ({ ...item, serverId: item.id })));
    })().catch((cause: unknown) => {
      if (!ignore) setError(errorOf(cause));
    });
    return () => {
      ignore = true;
    };
  }, [business, accountId, isOnline, selectedAccount?.serverId]);

  async function openCash(event: FormEvent) {
    event.preventDefault();
    if (!requirePedidosEnabled()) return;
    if (!client || !business || !authorization || !actorId) {
      setError("Inicia una sesión local autorizada para abrir la caja.");
      return;
    }
    const minor = parseMinorUnits(
      openingAmount,
      currencyScale(business.currency, business.locale),
      decimalSeparator,
    );
    if (minor === null || minor < ZERO) {
      setError("Escribe un fondo inicial válido.");
      return;
    }
    setWorking(true);
    const failure = await attempt(async () => {
      setError("");
      const { data, error: openError } = await client.rpc("open_business_cash", {
        p_operation_id: crypto.randomUUID(),
        p_business_id: business.id,
        p_device_id: device,
        p_actor_id: actorId,
        p_opening_amount: minor.toString(),
        p_participating_device_ids: participatingDeviceIds,
      });
      if (openError) setError(openError.message);
      else {
        setCash(data as CashRegister);
        await saveSalesCache({ cash: data as CashRegister });
        try {
          const updated = await refreshDeviceAuthorization(client, authorization);
          if (updated) {
            setAuthorization(updated);
            await reload(business.id, device, actorId);
          }
        } catch (cause) {
          setError(`La caja abrió, pero no se pudo actualizar la copia offline: ${errorOf(cause)}`);
        }
        setNotice(
          "Caja abierta para los celulares seleccionados. Cada uno sincroniza antes de operar sin conexión.",
        );
      }
    });
    if (failure) setError(errorOf(failure.cause));
    setWorking(false);
  }

  async function recordCashMovement(event: FormEvent) {
    event.preventDefault();
    if (!requirePedidosEnabled()) return;
    if (!client || !business || !cash || !actorId) {
      setError("Necesitas una caja abierta y una sesión local autorizada.");
      return;
    }
    const participant = cashSummary?.participants.find((item) => item.device_id === device);
    if (!participant || participant.finished_at) {
      setError("Este celular ya terminó su participación en la caja.");
      return;
    }
    const amountMinor = parseMinorUnits(
      movementAmount,
      currencyScale(business.currency, business.locale),
      decimalSeparator,
    );
    if (amountMinor === null || amountMinor <= ZERO || !movementReason.trim()) {
      setError("Escribe un importe positivo y un concepto.");
      return;
    }
    setWorking(true);
    const failure = await attempt(async () => {
      setError("");
      const recordedAt = new Date().toISOString();
      if (!isOnline) {
        if (!offlineAllowed() || !localPerson?.permissions["cash.collect"]) {
          setError("Este celular no tiene permiso vigente para registrar movimientos.");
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
        setPendingSalesCount((count) => count + 1);
        setNotice(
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
        if (error) setError(error.message);
        else {
          setNotice("Movimiento de caja registrado.");
          await reload(business.id, device, actorId);
        }
      }
      setMovementAmount("");
      setMovementReason("");
    });
    if (failure) setError(errorOf(failure.cause));
    setWorking(false);
  }

  async function finishCashParticipation() {
    if (!requirePedidosEnabled()) return;
    if (!client || !business || !cash || !actorId || !isOnline) {
      setError("Sincroniza este celular con conexión antes de terminar su participación.");
      return;
    }
    const pending = await salesStorage.pending(business.id);
    if (pending.length) {
      setError(`Sincroniza sus ${pending.length} operaciones antes de terminar este celular.`);
      return;
    }
    setWorking(true);
    const failure = await attempt(async () => {
      setError("");
      const { error } = await client.rpc("finish_business_cash_participation", {
        p_register_id: cash.id,
        p_device_id: device,
        p_actor_id: actorId,
      });
      if (error) setError(error.message);
      else {
        await reload(business.id, device, actorId);
        setNotice("Este celular terminó y sincronizó sus movimientos de caja.");
      }
    });
    if (failure) setError(errorOf(failure.cause));
    setWorking(false);
  }

  async function closeCash(event: FormEvent) {
    event.preventDefault();
    if (!requirePedidosEnabled()) return;
    if (!client || !business || !cash || !actorId || !localPerson?.permissions["cash.open"]) {
      setError("Necesitas permiso para cerrar la caja.");
      return;
    }
    const count = parseMinorUnits(
      countedAmount,
      currencyScale(business.currency, business.locale),
      decimalSeparator,
    );
    if (count === null || count < ZERO) {
      setError("Escribe el efectivo contado.");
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
      setError(
        "La caja sigue parcial: sincroniza y termina todos los celulares vigentes y resuelve las revisiones pendientes.",
      );
      return;
    }
    if (lostDevices.length > 0 && !lostDeviceReason.trim()) {
      setError(
        "Justifica el cierre mientras hay operaciones locales no verificadas de un celular perdido.",
      );
      return;
    }
    setWorking(true);
    const failure = await attempt(async () => {
      setError("");
      const { data, error } = await client.rpc("close_business_cash", {
        p_operation_id: crypto.randomUUID(),
        p_business_id: business.id,
        p_device_id: device,
        p_actor_id: actorId,
        p_counted_amount: count.toString(),
        p_lost_device_reason: lostDevices.length ? lostDeviceReason.trim() : null,
      });
      if (error) setError(error.message);
      else {
        await reload(business.id, device, actorId);
        setCountedAmount("");
        setLostDeviceReason("");
        setReviewQueueRevision((current) => current + 1);
        setNotice(
          data.review_status === "pending"
            ? `Caja cerrada con revisión pendiente por ${lostDevices.map((entry) => entry.name ?? entry.device_id).join(", ")}. Diferencia: ${formatMinorUnits(BigInt(data.difference_minor_units ?? "0"), business.currency, business.locale)}. El cierre no figura completo.`
            : `Caja cerrada. Diferencia: ${formatMinorUnits(BigInt(data.difference_minor_units ?? "0"), business.currency, business.locale)}. Las cuentas abiertas continúan en el siguiente turno.`,
        );
      }
    });
    if (failure) setError(errorOf(failure.cause));
    setWorking(false);
  }

  async function resolveCashReview(review: PendingCashReview) {
    if (!client || !business || !cashReviewReason.trim()) {
      setError("Escribe el motivo para declarar irrecuperables las operaciones locales.");
      return;
    }
    setWorking(true);
    const failure = await attempt(async () => {
      setError("");
      const { error } = await client.rpc("resolve_business_cash_review", {
        p_business_id: business.id,
        p_register_id: review.register_id,
        p_outcome: "irrecoverable",
        p_reason: cashReviewReason.trim(),
      });
      if (error) setError(error.message);
      else {
        setCashReviewReason("");
        setReviewQueueRevision((current) => current + 1);
        setNotice(
          "El cierre quedó resuelto como irrecuperable con motivo e historial. No se reconstruyeron operaciones ausentes.",
        );
      }
    });
    if (failure) setError(errorOf(failure.cause));
    setWorking(false);
  }

  async function reviewOperationTime(operation: TimeReview, decision: "accepted" | "corrected") {
    if (!client || !business || !timeReviewReason.trim()) {
      setError("Escribe el motivo de la revisión.");
      return;
    }
    const localTime = reviewTimes[`${operation.source}:${operation.operation_id}`];
    const correctedAt =
      decision === "corrected" && localTime ? new Date(localTime).toISOString() : null;
    if (decision === "corrected" && !correctedAt) {
      setError("Indica la hora corregida.");
      return;
    }
    setWorking(true);
    const failure = await attempt(async () => {
      setError("");
      const { error } = await client.rpc("review_business_operation_time", {
        p_business_id: business.id,
        p_source: operation.source,
        p_operation_id: operation.operation_id,
        p_decision: decision,
        p_corrected_at: correctedAt,
        p_reason: timeReviewReason.trim(),
      });
      if (error) setError(error.message);
      else {
        setTimeReviewReason("");
        const [queue, history] = await Promise.all([
          client.rpc("list_business_time_review_queue", { p_business_id: business.id }),
          client.rpc("list_business_operation_time_review_history", { p_business_id: business.id }),
        ]);
        if (queue.error) setError(queue.error.message);
        else if (history.error) setError(history.error.message);
        else {
          setTimeReviews(queue.data as TimeReview[]);
          setTimeReviewHistory(history.data as TimeReviewHistory[]);
          if (cash) await reload(business.id, device, actorId);
          setNotice("Hora revisada y conservada en el historial.");
        }
      }
    });
    if (failure) setError(errorOf(failure.cause));
    setWorking(false);
  }

  async function reviewUnverifiedOperation(
    operation: UnverifiedOperationReview,
    decision: "accepted" | "corrected" | "rejected",
  ) {
    const reason = unverifiedReviewReasons[operation.operation_id]?.trim();
    if (!client || !business || !reason) {
      setError("Escribe el motivo de la decisión.");
      return;
    }
    const permission =
      operation.source === "account" ||
      operation.source === "item" ||
      operation.source === "delivery" ||
      operation.source === "cancel"
        ? "orders.write"
        : "cash.collect";
    if (decision !== "rejected" && !localPerson?.permissions[permission]) {
      setError("Tu persona necesita el permiso de la operación además de operations.review.");
      return;
    }
    const correctedPayload = decision === "corrected" ? { ...operation.payload } : null;
    if (correctedPayload) {
      for (const field of unverifiedCorrectionFields[operation.source] ?? []) {
        const edited = unverifiedCorrectionValues[operation.operation_id]?.[field.key];
        if (edited === undefined) continue;
        if (field.type === "number") {
          if (edited === "" && operation.payload[field.key] === null) {
            correctedPayload[field.key] = null;
            continue;
          }
          if (!/^(0|[1-9][0-9]*)$/.test(edited)) {
            setError(`Corrige ${field.label} con un entero válido.`);
            return;
          }
          correctedPayload[field.key] =
            field.key === "amount" || field.key === "received" ? edited : Number(edited);
        } else if (field.key === "delivered") correctedPayload[field.key] = edited === "true";
        else correctedPayload[field.key] = edited;
      }
    }
    setWorking(true);
    const failure = await attempt(async () => {
      setError("");
      const { error } = await client.rpc("review_business_unverified_operation", {
        p_business_id: business.id,
        p_operation_id: operation.operation_id,
        p_decision: decision,
        p_corrected_payload: correctedPayload as import("@/backend/database.types").Json | null,
        p_reason: reason,
      });
      if (error) setError(error.message);
      else {
        if (operation.device_id === device) {
          await salesStorage.updateOperation(operation.operation_id, {
            status: decision === "rejected" ? "rejected" : "pending",
            payload: correctedPayload ?? operation.payload,
            error: undefined,
          });
        }
        setUnverifiedReviewReasons((current) => ({ ...current, [operation.operation_id]: "" }));
        setReviewQueueRevision((current) => current + 1);
        setNotice(
          decision === "rejected"
            ? "Operación rechazada con historial; la copia local se conserva."
            : decision === "corrected"
              ? "Corrección guardada; el celular original debe sincronizarla para aplicarla."
              : "Operación aceptada; el celular original debe sincronizarla para aplicarla.",
        );
      }
    });
    if (failure) setError(errorOf(failure.cause));
    setWorking(false);
  }

  async function reviewRefundConflict(
    review: RefundReview,
    outcome: "duplicate" | "two_returns",
    duplicateOperationId: string | null,
  ) {
    if (!client || !business || !refundReviewReason.trim()) {
      setError("Escribe el motivo de la revisión.");
      return;
    }
    setWorking(true);
    const failure = await attempt(async () => {
      setError("");
      const { error } = await client.rpc("review_business_refund_conflict", {
        p_business_id: business.id,
        p_payment_id: review.payment_id,
        p_outcome: outcome,
        p_duplicate_operation_id: duplicateOperationId,
        p_reason: refundReviewReason.trim(),
      });
      if (error) setError(error.message);
      else {
        setRefundReviewReason("");
        const [queue, history] = await Promise.all([
          client.rpc("list_business_refund_review_queue", { p_business_id: business.id }),
          client.rpc("list_business_refund_review_history", { p_business_id: business.id }),
        ]);
        if (queue.error) setError(queue.error.message);
        else if (history.error) setError(history.error.message);
        else {
          setRefundReviews(queue.data as RefundReview[]);
          setRefundReviewHistory(history.data as RefundReviewHistory[]);
          await reload(business.id, device, actorId);
          setNotice(
            outcome === "duplicate"
              ? "Reembolso duplicado conciliado; ambos registros permanecen en el historial."
              : "Se conservaron ambos reembolsos como devoluciones físicas distintas.",
          );
        }
      }
    });
    if (failure) setError(errorOf(failure.cause));
    setWorking(false);
  }

  async function reviewAccountPaymentConflict(
    conflict: AccountPaymentConflict,
    outcome: "duplicate" | "two_collections",
  ) {
    const reason = accountPaymentConflictReasons[conflict.operation_id]?.trim();
    if (!client || !business || !actorId || !reason) {
      setError("Escribe el motivo de la conciliación.");
      return;
    }
    if (outcome === "two_collections" && !localPerson?.permissions["cash.collect"]) {
      setError("Necesitas permiso de caja para registrar el segundo cobro físico.");
      return;
    }
    setWorking(true);
    const failure = await attempt(async () => {
      setError("");
      const { error } = await client.rpc("review_business_account_payment_conflict", {
        p_operation_id: conflict.operation_id,
        p_business_id: business.id,
        p_device_id: device,
        p_actor_id: actorId,
        p_outcome: outcome,
        p_reason: reason,
      });
      if (error) setError(error.message);
      else {
        await salesStorage.updateOperation(conflict.operation_id, {
          status: "resolved",
          error:
            outcome === "duplicate"
              ? "Conciliado como cobro duplicado."
              : "Segundo cobro físico registrado en caja.",
        });
        setAccountPaymentConflictReasons((current) => ({
          ...current,
          [conflict.operation_id]: "",
        }));
        setReviewQueueRevision((current) => current + 1);
        await reload(business.id, device, actorId);
        setNotice(
          outcome === "duplicate"
            ? "El cobro se confirmó como duplicado; no se añadió efectivo."
            : "El segundo cobro físico quedó registrado como entrada de caja.",
        );
      }
      setPendingSalesCount((await salesStorage.pending(business.id)).length);
    });
    if (failure) setError(errorOf(failure.cause));
    setWorking(false);
  }

  function selectSalesAccount(id: string) {
    setAccountId(id);
    setReceived("");
    setReceipt(null);
    setReceiptAccountId("");
  }

  function attendTableAccount(id: string) {
    if (id !== accountId) selectSalesAccount(id);
    requestAnimationFrame(() => document.getElementById("sales-current-account")?.focus());
  }

  function startTableAccount(tableId: string) {
    setSelectedTableId(tableId);
    setLinkedFrom(null);
    document.getElementById("account-name")?.focus();
  }

  async function createAccount(event: FormEvent) {
    event.preventDefault();
    if (!requirePedidosEnabled() || !client || !business || !actorId) return;
    const inheritedTable = linkedFrom
      ? paidAccounts.find((account) => account.id === linkedFrom || account.serverId === linkedFrom)
          ?.table_id
      : null;
    const tableId = selectedTableId || inheritedTable || null;
    if (!isOnline) {
      if (!offlineAllowed() || !cash) {
        setError(
          "Este celular no tiene una sesión vigente con permiso para vender en la caja preparada.",
        );
        return;
      }
      setWorking(true);
      setError("");
      const id = crypto.randomUUID();
      const account: Account = {
        id,
        name: accountName.trim(),
        service_mode: serviceMode,
        cash_entry_mode_at_open: business.cash_entry_mode,
        payment_timing_at_open:
          serviceMode === "counter"
            ? business.counter_payment_timing
            : business.takeout_payment_timing,
        service_tracking_at_open:
          serviceMode === "counter"
            ? business.counter_service_tracking
            : business.takeout_service_tracking,
        status: "open",
        table_id: tableId,
        created_at: new Date().toISOString(),
      };
      const failure = await attempt(async () => {
        const operationId = await queueSalesOperation("account", {
          localAccountId: id,
          name: account.name,
          serviceMode,
          linkedFrom,
          tableId,
        });
        if (!operationId) throw new Error("No se pudo guardar la venta en este celular.");
        const nextAccounts = [...accounts, account];
        setAccounts(nextAccounts);
        setAccountId(id);
        setItems([]);
        setReceived("");
        setReceipt(null);
        setReceiptAccountId("");
        setLinkedFrom(null);
        setLineServiceStatus(
          account.payment_timing_at_open === "before_service" ? "pending" : "delivered",
        );
        await saveSalesCache({
          accounts: nextAccounts,
          tables: tableId
            ? tables.map((table) =>
                table.id === tableId ? { ...table, status: "occupied" } : table,
              )
            : tables,
          items: { ...(salesCache?.items ?? {}), [id]: [] },
        });
        if (tableId)
          setTables((current) =>
            current.map((table) =>
              table.id === tableId ? { ...table, status: "occupied" } : table,
            ),
          );
        setSelectedTableId(tableId ?? "");
        setNotice("Cuenta guardada en este celular. Pendiente de sincronizar.");
      });
      if (failure) {
        setError(errorOf(failure.cause));
      }
      setWorking(false);
      return;
    }
    setWorking(true);
    const failure = await attempt(async () => {
      setError("");
      const { data, error: createError } = await client.rpc("create_business_account", {
        p_operation_id: crypto.randomUUID(),
        p_business_id: business.id,
        p_device_id: device,
        p_actor_id: actorId,
        p_name: accountName.trim(),
        p_service_mode: serviceMode,
        p_linked_from: linkedFrom,
        p_table_id: tableId,
      });
      if (createError) setError(createError.message);
      else {
        const opened = { ...(data as Account), serverId: data.id };
        const nextAccounts = [...accounts, opened];
        const nextTables = tables.map((table) =>
          table.id === opened.table_id ? { ...table, status: "occupied" as const } : table,
        );
        setAccounts(nextAccounts);
        setAccountId(data.id);
        setItems([]);
        setReceived("");
        setReceipt(null);
        setReceiptAccountId("");
        setLinkedFrom(null);
        setSelectedTableId(opened.table_id ?? "");
        setTables(nextTables);
        setLineServiceStatus(
          opened.payment_timing_at_open === "before_service" ? "pending" : "delivered",
        );
        await saveSalesCache({
          accounts: nextAccounts,
          tables: nextTables,
          items: { ...(salesCache?.items ?? {}), [opened.id]: [] },
        });
        setNotice("Cuenta abierta.");
      }
    });
    if (failure) setError(errorOf(failure.cause));
    setWorking(false);
  }

  async function createTable(event: FormEvent) {
    event.preventDefault();
    if (!client || !business || !isOnline) {
      setError("Crear una mesa requiere conexión.");
      return;
    }
    setWorking(true);
    const failure = await attempt(async () => {
      setError("");
      const { data, error: createError } = await client.rpc("create_business_table", {
        p_business_id: business.id,
        p_name: tableName.trim(),
      });
      if (createError) setError(createError.message);
      else {
        const created = data as BusinessTable;
        const nextTables = [...tables, created];
        setTables(nextTables);
        setSelectedTableId(created.id);
        setTableName("");
        await saveSalesCache({ tables: nextTables });
        setNotice(`${created.name} creada. Puedes abrir varias cuentas en ella.`);
      }
    });
    if (failure) setError(errorOf(failure.cause));
    setWorking(false);
  }

  async function releaseTable(table: BusinessTable) {
    if (!client || !business || !isOnline) return;
    setWorking(true);
    const failure = await attempt(async () => {
      setError("");
      const { data, error: releaseError } = await client.rpc("release_business_table", {
        p_business_id: business.id,
        p_table_id: table.id,
      });
      if (releaseError) setError(releaseError.message);
      else {
        const updated = data as BusinessTable;
        const nextTables = tables.map((candidate) =>
          candidate.id === table.id ? updated : candidate,
        );
        setTables(nextTables);
        await saveSalesCache({ tables: nextTables });
        if (selectedTableId === table.id) setSelectedTableId("");
        setNotice(`${table.name} liberada.`);
      }
    });
    if (failure) setError(errorOf(failure.cause));
    setWorking(false);
  }

  async function cancelEmptyAccount() {
    if (!requirePedidosEnabled()) return;
    if (!client || !business || !actorId || !accountId) return;
    if (!isOnline) {
      if (!offlineAllowed()) {
        setError("Este celular no tiene una sesión vigente para cancelar cuentas.");
        return;
      }
      setWorking(true);
      setError("");
      const failure = await attempt(async () => {
        const operationId = await queueSalesOperation("cancel", {
          localAccountId: accountId,
          reason: cancelReason.trim(),
        });
        if (!operationId) throw new Error("No se pudo guardar la cancelación en este celular.");
        const nextAccounts = accounts.filter((account) => account.id !== accountId);
        setAccounts(nextAccounts);
        setAccountId("");
        setItems([]);
        setCancelReason("");
        await saveSalesCache({ accounts: nextAccounts });
        setNotice("Cancelación sin cobro guardada en este celular. Pendiente de sincronizar.");
      });
      if (failure) {
        setError(errorOf(failure.cause));
      }
      setWorking(false);
      return;
    }
    setWorking(true);
    const failure = await attempt(async () => {
      setError("");
      const { error: cancelError } = await client.rpc("cancel_empty_business_account", {
        p_operation_id: crypto.randomUUID(),
        p_business_id: business.id,
        p_device_id: device,
        p_actor_id: actorId,
        p_account_id: accountId,
        p_reason: cancelReason.trim(),
      });
      if (cancelError) setError(cancelError.message);
      else {
        setAccounts((current) => current.filter((account) => account.id !== accountId));
        setAccountId("");
        setItems([]);
        setCancelReason("");
        setNotice("Cuenta cancelada sin cobro. Saldo: 0.");
      }
    });
    if (failure) setError(errorOf(failure.cause));
    setWorking(false);
  }

  async function addItem(event: FormEvent) {
    event.preventDefault();
    if (
      !requirePedidosEnabled() ||
      !client ||
      !business ||
      !actorId ||
      !accountId ||
      !selected ||
      selectedAccount?.status === "paid"
    )
      return;
    let productQuantity: number | null = null;
    let amountMinor: string | null = null;
    if (selected.sale_mode === "quantity") {
      productQuantity = Number(quantity);
      if (!Number.isSafeInteger(productQuantity) || productQuantity < 1) {
        setError("Escribe una cantidad entera mayor que cero.");
        return;
      }
    } else {
      const value = parseMinorUnits(
        amount,
        currencyScale(business.currency, business.locale),
        decimalSeparator,
      );
      if (value === null || value <= ZERO) {
        setError("Escribe un importe válido.");
        return;
      }
      amountMinor = value.toString();
    }
    if (paymentTiming === "before_service" && lineServiceStatus === "delivered") {
      setError("En este flujo primero se cobra y después se entrega.");
      return;
    }
    if (!isOnline) {
      if (!offlineAllowed()) {
        setError("Este celular no tiene una sesión vigente con permiso para registrar productos.");
        return;
      }
      const tracking = selectedAccount?.service_tracking_at_open ?? true;
      const delivered = tracking ? lineServiceStatus === "delivered" : true;
      const capacity = salesCache?.capacities?.find((entry) => entry.product_id === selected.id);
      if (
        selected.sale_mode === "quantity" &&
        business?.enabled_modules.includes("inventario") &&
        salesCache?.capacities === undefined
      ) {
        setError(
          "Sincroniza este celular para comprobar si el producto tiene control de existencias.",
        );
        return;
      }
      if (capacity && capacity.available_quantity < (productQuantity ?? 1)) {
        setError(
          `Este celular tiene ${capacity.available_quantity} unidades disponibles de ${selected.name}.`,
        );
        return;
      }
      setWorking(true);
      setError("");
      const failure = await attempt(async () => {
        const operationId = await queueSalesOperation("item", {
          localAccountId: accountId,
          productId: selected.id,
          quantity: productQuantity,
          amount: amountMinor,
          delivered,
          recipeId: capacity?.recipe_id ?? null,
          recipeVersion: capacity?.recipe_version ?? null,
          recipeSnapshotKnown: true,
        });
        if (!operationId) throw new Error("No se pudo guardar el producto en este celular.");
        const lineTotal =
          selected.sale_mode === "amount"
            ? BigInt(amountMinor!)
            : BigInt(selected.price_minor_units) * BigInt(productQuantity!);
        const units = productQuantity ?? 1;
        const item: Line = {
          id: operationId,
          product_id: selected.id,
          product_name: selected.name,
          sale_mode: selected.sale_mode,
          quantity: productQuantity,
          line_total_minor_units: lineTotal.toString(),
          service_status: delivered ? "delivered" : "pending",
          ready_quantity: 0,
          delivered_quantity: delivered ? units : 0,
          created_device_id: capacity ? device : null,
        };
        const nextItems = [...items, item];
        setItems(nextItems);
        setAmount("");
        setQuantity("1");
        const capacities = salesCache?.capacities?.map((entry) =>
          entry.product_id === selected.id
            ? {
                ...entry,
                available_quantity: entry.available_quantity - units,
                reserved_quantity: entry.reserved_quantity + (delivered ? 0 : units),
                quantity_on_hand:
                  entry.quantity_on_hand - (entry.recipe_id ? units : delivered ? units : 0),
              }
            : entry,
        );
        await saveSalesCache({
          items: { ...(salesCache?.items ?? {}), [accountId]: nextItems },
          ...(capacities ? { capacities } : {}),
        });
        setNotice("Producto guardado en este celular. Pendiente de sincronizar.");
      });
      if (failure) {
        setError(errorOf(failure.cause));
      }
      setWorking(false);
      return;
    }
    setWorking(true);
    const failure = await attempt(async () => {
      setError("");
      const { error: addError } = await client.rpc("add_business_account_item", {
        p_operation_id: crypto.randomUUID(),
        p_business_id: business.id,
        p_device_id: device,
        p_actor_id: actorId,
        p_account_id: accountId,
        p_product_id: selected.id,
        p_quantity: productQuantity,
        p_amount: amountMinor,
        p_delivered: lineServiceStatus === "delivered",
      });
      if (addError) setError(addError.message);
      else {
        const { data, error: itemsError } = await client.rpc("list_business_account_items", {
          p_account_id: accountId,
        });
        if (itemsError) setError(itemsError.message);
        else {
          const serverItems = (data as Line[]).map((item) => ({ ...item, serverId: item.id }));
          setItems(serverItems);
          const capResult = await client.rpc("list_business_inventory_sales_capacity", {
            p_business_id: business.id,
            p_device_id: device,
            p_actor_id: actorId,
          });
          if (capResult.error) throw capResult.error;
          await saveSalesCache({
            items: { ...(salesCache?.items ?? {}), [accountId]: serverItems },
            capacities: capResult.data as SalesCapacity[],
          });
        }
        setAmount("");
        setQuantity("1");
      }
    });
    if (failure) setError(errorOf(failure.cause));
    setWorking(false);
  }

  async function markServiceMovement(item: Line, movement: "prepared" | "delivered") {
    if (!requirePedidosEnabled() || !client || !business || !actorId || !selectedAccount) return;
    if (!selectedAccount.service_tracking_at_open && movement === "prepared") {
      setError("Esta cuenta se registró sin seguimiento de preparación.");
      return;
    }
    const movementQuantity = item.sale_mode === "amount" ? null : Number(serviceQuantity);
    if (
      item.sale_mode === "quantity" &&
      (!Number.isSafeInteger(movementQuantity) || movementQuantity! < 1)
    ) {
      setError("Escribe una cantidad entera mayor que cero.");
      return;
    }
    if (
      movement === "delivered" &&
      paymentTiming === "before_service" &&
      selectedAccount.status !== "paid"
    ) {
      setError("Cobra la cuenta antes de entregar los productos.");
      return;
    }
    const units = movementQuantity ?? 1;
    setWorking(true);
    setError("");
    const failure = await attempt(async () => {
      if (!isOnline) {
        if (!offlineAllowed() || !localPerson?.permissions["orders.write"])
          throw new Error(
            "Este celular no tiene una sesión vigente para registrar movimientos de atención.",
          );
        const operationId = await queueSalesOperation(
          movement === "prepared" ? "prepared" : "delivery",
          { localAccountId: accountId, localItemId: item.id, quantity: movementQuantity },
        );
        if (!operationId) throw new Error("No se pudo guardar el movimiento en este celular.");
        const nextItems = items.map((line) => {
          if (line.id !== item.id) return line;
          if (movement === "prepared")
            return { ...line, ready_quantity: (line.ready_quantity ?? 0) + units };
          const delivered = (line.delivered_quantity ?? 0) + units;
          return {
            ...line,
            ready_quantity: (line.ready_quantity ?? 0) - units,
            delivered_quantity: delivered,
            service_status: delivered >= (line.quantity ?? 1) ? "delivered" : "pending",
          };
        });
        const nextAccounts =
          selectedAccount.status === "paid" &&
          !nextItems.some((line) => line.service_status === "pending")
            ? accounts.filter((account) => account.id !== accountId)
            : accounts;
        setItems(nextItems);
        setAccounts(nextAccounts);
        const capacities = salesCache?.capacities?.map((entry) =>
          entry.product_id === item.product_id &&
          entry.reserved_quantity >= units &&
          (movement === "delivered" || entry.recipe_id)
            ? {
                ...entry,
                reserved_quantity: entry.reserved_quantity - units,
                quantity_on_hand: entry.recipe_id
                  ? entry.quantity_on_hand
                  : entry.quantity_on_hand - units,
              }
            : entry,
        );
        await saveSalesCache({
          accounts: nextAccounts,
          items: { ...(salesCache?.items ?? {}), [accountId]: nextItems },
          ...(capacities ? { capacities } : {}),
        });
        setNotice(
          `${movement === "prepared" ? "Preparación" : "Entrega"} guardada en este celular. Pendiente de comunicar.`,
        );
      } else {
        const operationId = crypto.randomUUID();
        const rpc =
          movement === "prepared" ? "mark_business_item_prepared" : "mark_business_item_delivered";
        const { data, error: movementError } = await client.rpc(rpc, {
          p_operation_id: operationId,
          p_business_id: business.id,
          p_device_id: device,
          p_actor_id: actorId,
          p_item_id: item.serverId ?? item.id,
          p_quantity: movementQuantity,
          p_recorded_at: new Date().toISOString(),
        });
        if (movementError) throw movementError;
        const nextItems = items.map((line) =>
          line.id === item.id ? ({ ...data, serverId: (data as Line).id } as Line) : line,
        );
        const nextAccounts =
          selectedAccount.status === "paid" &&
          !nextItems.some((line) => line.service_status === "pending")
            ? accounts.filter((account) => account.id !== accountId)
            : accounts;
        setItems(nextItems);
        setAccounts(nextAccounts);
        const capResult = await client.rpc("list_business_inventory_sales_capacity", {
          p_business_id: business.id,
          p_device_id: device,
          p_actor_id: actorId,
        });
        if (capResult.error) throw capResult.error;
        await saveSalesCache({
          accounts: nextAccounts,
          items: { ...(salesCache?.items ?? {}), [accountId]: nextItems },
          capacities: capResult.data as SalesCapacity[],
        });
      }
    });
    if (failure) {
      setError(errorOf(failure.cause));
    }
    setWorking(false);
  }

  async function markDelivered(item: Line) {
    await markServiceMovement(item, "delivered");
  }
  async function markPrepared(item: Line) {
    await markServiceMovement(item, "prepared");
  }

  async function moveItem(item: Line) {
    if (
      !requirePedidosEnabled() ||
      !client ||
      !business ||
      !actorId ||
      !selectedAccount ||
      selectedAccount.status === "paid"
    )
      return;
    const destination = accounts.find(
      (account) =>
        account.id === transferDestinationId || account.serverId === transferDestinationId,
    );
    if (
      !destination ||
      destination.id === selectedAccount.id ||
      destination.status === "paid" ||
      destination.table_id !== selectedAccount.table_id ||
      !selectedAccount.table_id
    ) {
      setError("Elige otra cuenta abierta de la misma mesa.");
      return;
    }
    let quantityToMove: number | null = null;
    if (item.sale_mode === "quantity") {
      quantityToMove = Number(transferQuantity);
      if (!Number.isSafeInteger(quantityToMove) || quantityToMove < 1) {
        setError("Indica una cantidad entera mayor que cero.");
        return;
      }
    }
    let allocation: {
      movedAmount: bigint;
      remainingAmount: bigint;
      remainingQuantity: number | null;
    };
    try {
      allocation = allocateTransfer(
        item.sale_mode,
        item.quantity,
        BigInt(item.line_total_minor_units),
        quantityToMove,
      );
    } catch (cause) {
      setError(errorOf(cause));
      return;
    }
    setWorking(true);
    const failure = await attempt(async () => {
      setError("");
      const operationId = crypto.randomUUID();
      const movedItem: Line = {
        ...item,
        id: item.quantity === quantityToMove || item.sale_mode === "amount" ? item.id : operationId,
        quantity: allocation.remainingQuantity === 0 ? item.quantity : quantityToMove,
        line_total_minor_units: allocation.movedAmount.toString(),
        serverId:
          item.quantity === quantityToMove || item.sale_mode === "amount"
            ? item.serverId
            : undefined,
      };
      const remainingItems =
        allocation.remainingQuantity === 0
          ? items.filter((line) => line.id !== item.id)
          : items.map((line) =>
              line.id === item.id
                ? {
                    ...line,
                    quantity: allocation.remainingQuantity,
                    line_total_minor_units: allocation.remainingAmount.toString(),
                  }
                : line,
            );
      const destinationItems = [...(salesCache?.items[destination.id] ?? []), movedItem];
      if (!isOnline) {
        if (!offlineAllowed()) {
          setError("Este celular no tiene una sesión vigente para separar productos.");
          return;
        }
        const queued = await salesStorage.enqueue({
          operationId,
          businessId: business.id,
          deviceId: device,
          authorizationId: authorization?.authorizationId,
          actorId,
          kind: "move_item",
          payload: {
            localAccountId: selectedAccount.id,
            sourceLocalAccountId: selectedAccount.id,
            destinationLocalAccountId: destination.id,
            localItemId: item.id,
            quantity: quantityToMove,
          },
          createdAt: new Date().toISOString(),
          status: "pending",
        });
        void queued;
        const nextItems = {
          ...(salesCache?.items ?? {}),
          [selectedAccount.id]: remainingItems,
          [destination.id]: destinationItems,
        };
        const transfer: SaleTransfer = {
          operation_id: operationId,
          source_account_id: selectedAccount.id,
          source_account_name: selectedAccount.name,
          destination_account_id: destination.id,
          destination_account_name: destination.name,
          source_item_id: item.id,
          destination_item_id: movedItem.id,
          quantity: quantityToMove,
          amount_minor_units: allocation.movedAmount.toString(),
          created_at: new Date().toISOString(),
          status: "pending",
        };
        const nextTransfers = [transfer, ...(salesCache?.transfers ?? [])];
        setItems(remainingItems);
        setAccountId(destination.id);
        setItems(destinationItems);
        setPendingSalesCount((count) => count + 1);
        await saveSalesCache({ items: nextItems, transfers: nextTransfers });
        setNotice(
          `${formatMinorUnits(allocation.movedAmount, business.currency, business.locale)} trasladados de ${selectedAccount.name} a ${destination.name}. Ambos saldos se conservaron.`,
        );
        setTransferDestinationId("");
        return;
      }
      const sourceServerItemId = item.serverId ?? (isOnline ? item.id : "");
      const destinationServerAccountId = destination.serverId ?? (isOnline ? destination.id : "");
      if (!sourceServerItemId || !destinationServerAccountId) {
        setError("Sincroniza la cuenta y el producto antes de trasladarlos.");
        return;
      }
      const { error: moveError } = await client.rpc("move_business_account_item", {
        p_operation_id: operationId,
        p_business_id: business.id,
        p_device_id: device,
        p_actor_id: actorId,
        p_source_item_id: sourceServerItemId,
        p_destination_account_id: destinationServerAccountId,
        p_quantity: quantityToMove,
      });
      if (moveError) setError(moveError.message);
      else {
        await reload(business.id, device, actorId);
        setAccountId(destination.id);
        setNotice(
          `${formatMinorUnits(allocation.movedAmount, business.currency, business.locale)} trasladados de ${selectedAccount.name} a ${destination.name}.`,
        );
      }
    });
    if (failure) setError(errorOf(failure.cause));
    setWorking(false);
  }

  function cachedReceiptKey(snapshot: SalesSnapshot, id: string) {
    return Object.entries(snapshot.receipts ?? {}).find(
      ([key, candidate]) =>
        key === id || candidate.account.id === id || snapshot.accountIds?.[key] === id,
    )?.[0];
  }

  async function loadReceipt(id: string) {
    if (!client) return;
    if (!isOnline) {
      const snapshot = await salesStorage.readSnapshot(business?.id ?? "");
      const key = snapshot && cachedReceiptKey(snapshot, id);
      if (snapshot && key) {
        setReceipt(snapshot.receipts[key] as Receipt);
        setReceiptAccountId(id);
        return;
      }
      setError(
        "Este celular no tiene una copia local de ese cobro. Sin conexión no se puede validar el reembolso.",
      );
      return;
    }
    const { data, error: receiptError } = await client.rpc("get_business_receipt", {
      p_account_id: id,
    });
    if (receiptError) setError(receiptError.message);
    else {
      const parsed = data as unknown as Receipt;
      setReceipt(parsed);
      setReceiptAccountId(id);
      await saveSalesCache({
        receipts: { ...(salesCache?.receipts ?? {}), [id]: parsed },
        paymentIds: { ...(salesCache?.paymentIds ?? {}), [id]: parsed.payment.id },
      });
    }
  }

  async function submitRefund(event: FormEvent) {
    event.preventDefault();
    if (!requirePedidosEnabled()) return;
    if (
      !client ||
      !business ||
      !authorization ||
      !actorId ||
      !receipt ||
      business.refund_mode === "disabled"
    )
      return;
    if (
      accountPaymentConflicts.some(
        (conflict) => conflict.payment_id === receipt.payment.id && conflict.status === "pending",
      )
    ) {
      setError("Resuelve primero el conflicto de cobro de esta cuenta.");
      return;
    }
    const snapshot = await salesStorage.readSnapshot(business.id);
    const cacheKey = snapshot && cachedReceiptKey(snapshot, receiptAccountId);
    if (!cacheKey || !snapshot) {
      setError("Este celular no tiene una copia local del cobro original.");
      return;
    }
    const operationId = crypto.randomUUID();
    const recordedAt = new Date().toISOString();
    const refundItem = refundItemId ? receipt.items.find((item) => item.id === refundItemId) : null;
    const quantity = refundItem?.sale_mode === "quantity" ? Number(refundQuantity) : null;
    if (
      refundItem?.sale_mode === "quantity" &&
      (!Number.isSafeInteger(quantity) || quantity! < 1)
    ) {
      setError("Indica una cantidad válida.");
      return;
    }
    setWorking(true);
    const failure = await attempt(async () => {
      setError("");
      if (!isOnline) {
        if (!offlineAllowed() || !localPerson?.permissions["cash.collect"]) {
          setError("Este celular no tiene permiso vigente para reembolsar.");
          return;
        }
        await salesStorage.enqueue({
          operationId,
          businessId: business.id,
          deviceId: device,
          authorizationId: authorization?.authorizationId,
          actorId,
          kind: "refund",
          payload: {
            localAccountId: cacheKey,
            serverAccountId: receipt.account.id,
            paymentId: receipt.payment.id,
            localItemId: refundItem?.id ?? null,
            serverItemId: refundItem?.id ?? null,
            quantity,
            reason: refundReason.trim(),
          },
          createdAt: recordedAt,
          status: "pending",
        });
        setPendingSalesCount((count) => count + 1);
        setNotice(
          "Reembolso guardado localmente. Puede que otro celular ya haya reembolsado el cobro; se comprobará al sincronizar.",
        );
        setRefundReason("");
        setRefundItemId("");
        return;
      }
      const paymentId =
        snapshot.paymentIds?.[cacheKey] ??
        (receipt.payment.id === cacheKey ? undefined : receipt.payment.id);
      if (!paymentId) {
        setError("El cobro original aún no está sincronizado; sincroniza antes de reembolsar.");
        return;
      }
      const serverItemId = refundItem
        ? (Object.values(snapshot.items)
            .flat()
            .find((item) => item.id === refundItem.id || item.serverId === refundItem.id)
            ?.serverId ?? refundItem.id)
        : null;
      const { error } = await client.rpc("create_business_refund", {
        p_operation_id: operationId,
        p_business_id: business.id,
        p_device_id: device,
        p_actor_id: actorId,
        p_payment_id: paymentId,
        p_item_id: serverItemId,
        p_quantity: quantity,
        p_reason: refundReason.trim(),
        p_recorded_at: recordedAt,
      });
      if (error) setError(error.message);
      else {
        setNotice("Reembolso registrado en la caja abierta y vinculado al cobro original.");
        setRefundReason("");
        setRefundItemId("");
        await loadReceipt(receiptAccountId);
      }
    });
    if (failure) setError(errorOf(failure.cause));
    setWorking(false);
  }

  async function submitCorrection(event: FormEvent) {
    event.preventDefault();
    if (!requirePedidosEnabled()) return;
    if (!client || !business || !authorization || !actorId || !receipt) return;
    const snapshot = await salesStorage.readSnapshot(business.id);
    const cacheKey = snapshot && cachedReceiptKey(snapshot, receiptAccountId);
    if (!cacheKey || !snapshot) {
      setError("Este celular no tiene una copia local del cobro original.");
      return;
    }
    const receivedMinor = parseMinorUnits(
      correctionReceived,
      currencyScale(business.currency, business.locale),
      decimalSeparator,
    );
    if (
      receivedMinor === null ||
      receivedMinor < BigInt(receipt.payment.total_minor_units) ||
      !correctionReason.trim()
    ) {
      setError("El efectivo corregido debe cubrir el total e incluir un motivo.");
      return;
    }
    const operationId = crypto.randomUUID();
    const recordedAt = new Date().toISOString();
    setWorking(true);
    const failure = await attempt(async () => {
      setError("");
      if (!isOnline) {
        if (!offlineAllowed() || !localPerson?.permissions["cash.collect"]) {
          setError("Este celular no tiene permiso vigente para corregir cobros.");
          return;
        }
        await salesStorage.enqueue({
          operationId,
          businessId: business.id,
          deviceId: device,
          authorizationId: authorization?.authorizationId,
          actorId,
          kind: "correction",
          payload: {
            localAccountId: cacheKey,
            received: receivedMinor.toString(),
            reason: correctionReason.trim(),
          },
          createdAt: recordedAt,
          status: "pending",
        });
        setPendingSalesCount((count) => count + 1);
        setNotice(
          "Corrección guardada localmente sin registrar salida de efectivo. Se comprobará al sincronizar.",
        );
      } else {
        const paymentId = snapshot.paymentIds?.[cacheKey] ?? receipt.payment.id;
        const { error } = await client.rpc("correct_business_payment", {
          p_operation_id: operationId,
          p_business_id: business.id,
          p_device_id: device,
          p_actor_id: actorId,
          p_payment_id: paymentId,
          p_received: receivedMinor.toString(),
          p_reason: correctionReason.trim(),
          p_recorded_at: recordedAt,
        });
        if (error) setError(error.message);
        else {
          setNotice("Corrección registrada sin cambiar el efectivo de caja.");
          await loadReceipt(receiptAccountId);
        }
      }
      setCorrectionReceived("");
      setCorrectionReason("");
    });
    if (failure) setError(errorOf(failure.cause));
    setWorking(false);
  }

  async function submitItemCancellation(event: FormEvent) {
    event.preventDefault();
    if (!requirePedidosEnabled()) return;
    if (!client || !business || !authorization || !actorId || !receipt || !cancelItemId) return;
    const item = receipt.items.find((line) => line.id === cancelItemId);
    if (!item) {
      setError("Selecciona el producto pagado que se va a cancelar.");
      return;
    }
    const refunded = (receipt.refundItems ?? [])
      .filter((refund) => refund.item_id === item.id)
      .reduce((sum, refund) => sum + BigInt(refund.amount_minor_units), ZERO);
    if (business.refund_mode === "disabled") {
      setError(
        "Los reembolsos están deshabilitados. Pide a una persona autorizada que habilite la opción antes de cancelar el producto.",
      );
      return;
    }
    if (refunded < BigInt(item.line_total_minor_units)) {
      setError("Reembolsa el producto completo según la configuración antes de cancelarlo.");
      return;
    }
    const snapshot = await salesStorage.readSnapshot(business.id);
    const cacheKey = snapshot && cachedReceiptKey(snapshot, receiptAccountId);
    if (!cacheKey || !snapshot) {
      setError("Este celular no tiene una copia local del cobro original.");
      return;
    }
    const operationId = crypto.randomUUID();
    const recordedAt = new Date().toISOString();
    setWorking(true);
    const failure = await attempt(async () => {
      setError("");
      if (!isOnline) {
        if (!offlineAllowed() || !localPerson?.permissions["cash.collect"]) {
          setError("Este celular no tiene permiso vigente para cancelar productos cobrados.");
          return;
        }
        await salesStorage.enqueue({
          operationId,
          businessId: business.id,
          deviceId: device,
          authorizationId: authorization?.authorizationId,
          actorId,
          kind: "cancel_item",
          payload: {
            localAccountId: cacheKey,
            localItemId: item.id,
            reason: cancelItemReason.trim(),
          },
          createdAt: recordedAt,
          status: "pending",
        });
        setPendingSalesCount((count) => count + 1);
        setNotice(
          "Cancelación guardada localmente y vinculada al reembolso. Se comprobará al sincronizar.",
        );
      } else {
        const serverItemId =
          Object.values(snapshot.items)
            .flat()
            .find((candidate) => candidate.id === item.id || candidate.serverId === item.id)
            ?.serverId ?? item.id;
        const { error } = await client.rpc("cancel_paid_business_item", {
          p_operation_id: operationId,
          p_business_id: business.id,
          p_device_id: device,
          p_actor_id: actorId,
          p_item_id: serverItemId,
          p_reason: cancelItemReason.trim(),
          p_recorded_at: recordedAt,
        });
        if (error) setError(error.message);
        else {
          setNotice("Producto cancelado con vínculo al reembolso.");
          await loadReceipt(receiptAccountId);
        }
      }
      setCancelItemId("");
      setCancelItemReason("");
    });
    if (failure) setError(errorOf(failure.cause));
    setWorking(false);
  }

  async function pay(event: FormEvent) {
    event.preventDefault();
    if (!requirePedidosEnabled() || !client || !business || !actorId || !accountId) return;
    if (
      paymentTiming === "after_service" &&
      items.some((item) => item.service_status === "pending")
    ) {
      setError("Entrega todos los productos antes de cobrar.");
      return;
    }
    const receivedMinor =
      cashEntryMode === "exact"
        ? total
        : parseMinorUnits(
            received,
            currencyScale(business.currency, business.locale),
            decimalSeparator,
          );
    if (receivedMinor === null || receivedMinor < total) {
      setError("El efectivo recibido no cubre el total.");
      return;
    }
    const recordedAt = new Date().toISOString();
    if (!isOnline) {
      if (!offlineAllowed() || !localPerson?.permissions["cash.collect"]) {
        setError("Este celular no tiene una sesión vigente con permiso para cobrar.");
        return;
      }
      setWorking(true);
      setError("");
      const failure = await attempt(async () => {
        const operationId = await queueSalesOperation("payment", {
          localAccountId: accountId,
          received: receivedMinor.toString(),
        });
        if (!operationId) throw new Error("No se pudo guardar el cobro en este celular.");
        const now = new Date().toISOString();
        const name = selectedAccount?.name ?? "Cuenta";
        const localReceipt: Receipt = {
          business: { name: business.name, currency: business.currency, locale: business.locale },
          account: { id: accountId, name },
          items,
          payment: {
            id: operationId,
            total_minor_units: total.toString(),
            received_minor_units: receivedMinor.toString(),
            change_minor_units: (receivedMinor - total).toString(),
            created_at: now,
          },
          issuer: localPerson.email,
          paidAt: now,
          reissuedAt: now,
          syncStatus: "pending",
        };
        const hasPendingItems = items.some((item) => item.service_status === "pending");
        const nextAccounts = hasPendingItems
          ? accounts.map((account) =>
              account.id === accountId ? { ...account, status: "paid" as const } : account,
            )
          : accounts.filter((account) => account.id !== accountId);
        const nextPaid = [{ id: accountId, name, paid_at: now }, ...paidAccounts];
        setReceipt(localReceipt);
        setReceiptAccountId(accountId);
        setPaidAccounts(nextPaid);
        setAccounts(nextAccounts);
        if (!hasPendingItems) {
          setAccountId("");
          setItems([]);
        }
        setReceived("");
        await saveSalesCache({
          accounts: nextAccounts,
          paidAccounts: nextPaid,
          receipts: { ...(salesCache?.receipts ?? {}), [accountId]: localReceipt },
        });
        setNotice(
          "Cobro guardado en este celular. Pendiente de sincronizar; el total sigue pagado localmente.",
        );
      });
      if (failure) {
        setError(errorOf(failure.cause));
      }
      setWorking(false);
      return;
    }
    setWorking(true);
    const failure = await attempt(async () => {
      setError("");
      const { data: paymentData, error: payError } = await client.rpc("pay_business_account", {
        p_operation_id: crypto.randomUUID(),
        p_business_id: business.id,
        p_device_id: device,
        p_actor_id: actorId,
        p_account_id: accountId,
        p_received: receivedMinor.toString(),
        p_recorded_at: recordedAt,
      });
      if (payError) setError(payError.message);
      else {
        const { data: receiptData, error: receiptError } = await client.rpc(
          "get_business_receipt",
          {
            p_account_id: accountId,
          },
        );
        if (receiptError) setError(receiptError.message);
        else {
          const parsedReceipt = receiptData as unknown as Receipt;
          const hasPendingItems = items.some((item) => item.service_status === "pending");
          const nextAccounts = hasPendingItems
            ? accounts.map((account) =>
                account.id === accountId ? { ...account, status: "paid" as const } : account,
              )
            : accounts.filter((account) => account.id !== accountId);
          const nextPaid = [
            { id: accountId, name: parsedReceipt.account.name, paid_at: parsedReceipt.paidAt },
            ...paidAccounts.filter((account) => account.id !== accountId),
          ];
          setReceipt(parsedReceipt);
          setReceiptAccountId(accountId);
          setPaidAccounts(nextPaid);
          setAccounts(nextAccounts);
          if (!hasPendingItems) {
            setAccountId("");
            setItems([]);
          }
          setReceived("");
          await saveSalesCache({
            accounts: nextAccounts,
            paidAccounts: nextPaid,
            paymentIds: { ...(salesCache?.paymentIds ?? {}), [accountId]: paymentData.id },
            receipts: { ...(salesCache?.receipts ?? {}), [accountId]: parsedReceipt },
          });
          await reload(business.id, device, actorId);
          setNotice("Cobro registrado en efectivo.");
        }
      }
    });
    if (failure) setError(errorOf(failure.cause));
    setWorking(false);
  }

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
    if (!manualChatConfigSource) {
      setManualChatConfigurationHash("");
      return;
    }
    void hashManualSalesConfiguration(JSON.parse(manualChatConfigSource)).then(
      setManualChatConfigurationHash,
    );
  }, [manualChatConfigSource]);
  const manualChatBusinessId = business?.id;
  const mayUseManualChat = !!(
    localPerson?.permissions["orders.write"] || localPerson?.permissions["business.configure"]
  );
  useEffect(() => {
    if (!client || !manualChatBusinessId || !isOnline || !mayUseManualChat) {
      setManualChatSettings(null);
      return;
    }
    let ignore = false;
    void client
      .rpc("get_business_manual_chat_settings", { p_business_id: manualChatBusinessId })
      .then(({ data, error: settingsError }) => {
        if (ignore) return;
        if (settingsError) {
          setError(errorOf(settingsError));
          return;
        }
        setManualChatSettings((data as ManualChatSettings[])[0] ?? null);
      });
    return () => {
      ignore = true;
    };
  }, [manualChatBusinessId, isOnline, mayUseManualChat]);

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
  const manualChatContext: ManualSalesContext = {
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
      .filter((participant) => participatingDeviceIds.includes(participant.device_id))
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

  async function executeManualProposal(proposal: ManualSalesProposal) {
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
      activeSettings.configuration_hash !== manualChatConfigurationHash ||
      activeSettings.daily_cost_usd >= activeSettings.daily_limit_usd
    )
      throw new Error(
        "El chat se desactivó o su configuración cambió. Prepara una propuesta nueva.",
      );
    const account = accounts.find((row) => (row.serverId ?? row.id) === proposal.accountId);
    const accountContext = manualChatContext.accounts.find((row) => row.id === proposal.accountId);
    const paidAccount = paidAccounts.find((row) => (row.serverId ?? row.id) === proposal.accountId);
    const line = manualChatContext.items.find((row) => row.id === proposal.itemId);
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
        if (received < total)
          throw new Error("El efectivo recibido no cubre el total de la cuenta.");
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

  if (!client)
    return (
      <main className="sales-main">
        <Alert data-tone="error">
          <AlertTitle>Backend sin configurar</AlertTitle>
          <AlertDescription>
            Inicia Supabase local y ejecuta <code>pnpm backend:env</code>.
          </AlertDescription>
        </Alert>
      </main>
    );
  const content = (
    <div
      className="nomos-shell"
      data-accent={
        (authorization?.snapshot.business as { accent?: string } | undefined)?.accent ?? "menta"
      }
    >
      <main id="business-content" className="sales-main">
        <header className="business-heading">
          <div>
            <p className="eyebrow">
              {activeSalesLink === "mesas"
                ? "MESAS / ATENCIÓN EN SALÓN"
                : "PEDIDOS / MOSTRADOR Y PARA LLEVAR"}
            </p>
            <h1>{business?.name ?? "Ventas"}</h1>
            <p>
              {activeSalesLink === "mesas"
                ? "Encuentra una mesa y continúa la atención de sus cuentas."
                : "Cuenta, productos y efectivo en un solo recorrido."}
            </p>
          </div>
          <span className="business-mark">
            {activeSalesLink === "mesas" ? (
              <LayoutGrid aria-hidden="true" />
            ) : (
              <ShoppingBag aria-hidden="true" />
            )}
          </span>
        </header>
        {!business && (
          <section className="business-card">
            <h2>Inicia sesión para vender</h2>
            <Button
              onClick={() => {
                window.location.href = "/configuracion#dispositivos";
              }}
            >
              Preparar o iniciar sesión local
            </Button>
          </section>
        )}
        {session && business && (!authorization || !actorId) && (
          <Alert>
            <AlertTitle>Celular sin sesión local</AlertTitle>
            <AlertDescription>
              Prepara este celular e inicia sesión con PIN antes de vender.{" "}
              <a href="/configuracion#dispositivos">Ir a Configuración → Dispositivos</a>
            </AlertDescription>
          </Alert>
        )}
        {business && authorization && actorId && (
          <>
            {!pedidosEnabled && (
              <Alert data-tone="error">
                <AlertTitle>Pedidos desactivado</AlertTitle>
                <AlertDescription>
                  El historial permanece disponible para consulta. Las ventas, cobros y movimientos
                  nuevos están bloqueados.
                </AlertDescription>
              </Alert>
            )}
            {business.enabled_modules.includes("mesas") && (
              <SalesTables
                key={business.id}
                tables={describeSalesTables(tables, accounts, salesCache?.items ?? {}, {
                  counter: business.counter_payment_timing,
                  takeout: business.takeout_payment_timing,
                })}
                accountId={accountId}
                preferredTableId={selectedAccount?.table_id ?? selectedTableId}
                isOnline={isOnline}
                working={working}
                canOpenAccount={Boolean(cash && pedidosEnabled)}
                accountBlockReason={
                  pedidosEnabled
                    ? "Abre caja para atender o abrir cuentas."
                    : "Pedidos está desactivado. Puedes consultar las mesas."
                }
                onOpenAccount={startTableAccount}
                onSelectAccount={attendTableAccount}
                onReleaseTable={(table) => void releaseTable(table)}
                createTableForm={
                  <form
                    className="inline-form tables-create-form"
                    onSubmit={(event) => void createTable(event)}
                  >
                    <Field>
                      <FieldLabel htmlFor="new-table-name">Nueva mesa</FieldLabel>
                      <Input
                        id="new-table-name"
                        value={tableName}
                        onChange={(event) => setTableName(event.target.value)}
                        placeholder="Ej. Mesa 1"
                        maxLength={80}
                        required
                      />
                    </Field>
                    <Button type="submit" variant="outline" disabled={working || !isOnline}>
                      Crear mesa
                    </Button>
                  </form>
                }
              />
            )}
            {pedidosEnabled && (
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
                onApprove={executeManualProposal}
              />
            )}
            {!cash && (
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
                <form onSubmit={(event) => void openCash(event)}>
                  <FieldGroup>
                    <Field>
                      <FieldLabel htmlFor="opening-amount">
                        Fondo inicial ({business.currency})
                      </FieldLabel>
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
                            checked={participatingDeviceIds.includes(participant.device_id)}
                            onChange={(event) =>
                              setParticipatingDeviceIds((current) =>
                                event.target.checked
                                  ? [...current, participant.device_id]
                                  : current.filter((id) => id !== participant.device_id),
                              )
                            }
                          />
                          <span>{participant.name}</span>
                          <small>
                            Autorizado hasta {new Date(participant.expires_at).toLocaleString()}
                          </small>
                        </label>
                      ))}
                    </fieldset>
                    <Button
                      type="button"
                      disabled={working || !participatingDeviceIds.includes(device)}
                      onClick={(event) => void openCash(event as unknown as FormEvent)}
                    >
                      Abrir caja
                    </Button>
                  </FieldGroup>
                </form>
              </section>
            )}
            {cash && (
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
                    <Button
                      variant="outline"
                      disabled={working || !isOnline || !session}
                      onClick={() => void syncSales()}
                    >
                      {pendingSalesCount ? "Sincronizar ahora" : "Actualizar operaciones"}
                    </Button>
                  </div>
                )}
              </section>
            )}
            {cash && cashSummary && (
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
                      : cashSummary.participants.some(
                            (participant) => participant.status === "lost",
                          )
                        ? "Cierre con revisión"
                        : "Todos sincronizados"}
                  </Badge>
                </div>
                <p className="small-note">
                  Fondo inicial + cobros netos + entradas − reembolsos y salidas. El efectivo
                  recibido y el cambio no duplican ingresos.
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
                          {movement.permission === "cash.collect"
                            ? "Cobrar caja"
                            : movement.permission}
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
                  <p role="status">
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
              </section>
            )}
            {cash && cashSummary && (
              <section className="business-card">
                <h2>Movimiento de caja</h2>
                <form onSubmit={(event) => void recordCashMovement(event)}>
                  <FieldGroup>
                    <Field>
                      <FieldLabel htmlFor="movement-direction">Dirección del movimiento</FieldLabel>
                      <select
                        id="movement-direction"
                        value={movementDirection}
                        onChange={(event) =>
                          setMovementDirection(event.target.value as "in" | "out")
                        }
                      >
                        <option value="in">Entrada de efectivo</option>
                        <option value="out">Retiro de efectivo</option>
                      </select>
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="movement-amount">
                        Importe ({business.currency})
                      </FieldLabel>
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
                          (participant) =>
                            participant.device_id === device && !participant.finished_at,
                        )
                      }
                    >
                      Registrar movimiento
                    </Button>
                  </FieldGroup>
                </form>
              </section>
            )}
            {cash && cashSummary && localPerson?.permissions["cash.open"] && (
              <section className="business-card">
                <h2>Cerrar turno de caja</h2>
                <p>
                  El cierre completo espera que cada celular vigente termine y sincronice. Las
                  cuentas abiertas continúan en el siguiente turno.
                </p>
                <form onSubmit={(event) => void closeCash(event)}>
                  <FieldGroup>
                    <Field>
                      <FieldLabel htmlFor="cash-counted">
                        Efectivo contado ({business.currency})
                      </FieldLabel>
                      <Input
                        id="cash-counted"
                        inputMode="decimal"
                        value={countedAmount}
                        onChange={(event) => setCountedAmount(event.target.value)}
                        required
                      />
                    </Field>
                    {cashSummary.participants.some(
                      (participant) => participant.status === "lost",
                    ) && (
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
                          El cierre queda pendiente y no se considera completo hasta recuperar las
                          operaciones o declarar su pérdida irrecuperable.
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
                          (participant) =>
                            participant.status !== "lost" && !participant.finished_at,
                        ) ||
                        cashSummary.time_review_pending ||
                        cashSummary.refund_review_pending ||
                        (cashSummary.participants.some(
                          (participant) => participant.status === "lost",
                        ) &&
                          !lostDeviceReason.trim())
                      }
                    >
                      Cerrar caja
                    </Button>
                  </FieldGroup>
                </form>
              </section>
            )}
            {(salesCache?.transfers?.length ?? 0) > 0 && (
              <section className="business-card">
                <h2>Traslados entre cuentas</h2>
                <p>El registro conserva el origen, el destino y el importe trasladado.</p>
                <div className="sales-history">
                  {(salesCache?.transfers ?? []).slice(0, 10).map((transfer) => (
                    <p key={transfer.operation_id}>
                      {transfer.source_account_name} → {transfer.destination_account_name} ·{" "}
                      {formatMinorUnits(
                        BigInt(transfer.amount_minor_units),
                        business!.currency,
                        business!.locale,
                      )}{" "}
                      · {transfer.status === "pending" ? "Pendiente de sincronizar" : "Registrado"}
                    </p>
                  ))}
                </div>
              </section>
            )}
            {cash && (
              <section className="business-card">
                <div className="business-section-title">
                  <div>
                    <p className="eyebrow">03 / CUENTA</p>
                    <h2>Abrir una venta</h2>
                  </div>
                </div>
                <form onSubmit={(event) => void createAccount(event)}>
                  <FieldGroup>
                    <Field>
                      <label className="sales-label" htmlFor="account-name">
                        Nombre de la cuenta
                      </label>
                      <input
                        className="sales-input"
                        id="account-name"
                        value={accountName}
                        onChange={(event) => setAccountName(event.target.value)}
                        maxLength={120}
                        required
                      />
                    </Field>
                    {business.enabled_modules.includes("mesas") && (
                      <Field>
                        <FieldLabel htmlFor="sale-table">Mesa (opcional)</FieldLabel>
                        <select
                          id="sale-table"
                          value={selectedTableId}
                          onChange={(event) => setSelectedTableId(event.target.value)}
                        >
                          <option value="">Sin mesa</option>
                          {tables.map((table) => (
                            <option key={table.id} value={table.id}>
                              {table.name} ·{" "}
                              {table.status === "occupied" ? "ocupada" : "disponible"}
                            </option>
                          ))}
                        </select>
                      </Field>
                    )}
                    <Field>
                      <FieldLabel htmlFor="service-mode">Tipo de atención</FieldLabel>
                      <select
                        id="service-mode"
                        value={serviceMode}
                        onChange={(event) => {
                          const mode = event.target.value as "counter" | "takeout";
                          setServiceMode(mode);
                          setLineServiceStatus(
                            (mode === "counter"
                              ? business.counter_payment_timing
                              : business.takeout_payment_timing) === "before_service"
                              ? "pending"
                              : "delivered",
                          );
                        }}
                      >
                        <option value="counter">Mostrador</option>
                        <option value="takeout">Para llevar</option>
                      </select>
                    </Field>
                    <Button
                      type="button"
                      disabled={working}
                      onClick={(event) => void createAccount(event as unknown as FormEvent)}
                    >
                      <Plus data-icon="inline-start" /> Abrir cuenta
                    </Button>
                  </FieldGroup>
                </form>
                <div className="sales-accounts">
                  {accounts.map((account) => {
                    const accountItems = salesCache?.items[account.id] ?? [];
                    const accountTotal = accountItems.reduce(
                      (sum, item) => sum + BigInt(item.line_total_minor_units),
                      ZERO,
                    );
                    const tableName = tables.find((table) => table.id === account.table_id)?.name;
                    return (
                      <Button
                        key={account.id}
                        variant={account.id === accountId ? "secondary" : "outline"}
                        onClick={() => selectSalesAccount(account.id)}
                      >
                        {account.name}
                        {tableName ? ` · ${tableName}` : ""} ·{" "}
                        {formatMinorUnits(accountTotal, business.currency, business.locale)} ·{" "}
                        {account.status === "paid" ? "Pagada" : "Abierta"} ·{" "}
                        {accountItems.reduce(
                          (sum, item) =>
                            sum +
                            Math.max(
                              0,
                              (item.quantity ?? 1) -
                                (item.delivered_quantity ??
                                  (item.service_status === "delivered" ? (item.quantity ?? 1) : 0)),
                            ),
                          0,
                        )}{" "}
                        por entregar
                      </Button>
                    );
                  })}
                </div>
                {paidAccounts.length > 0 && (
                  <div className="sales-history">
                    <p className="eyebrow">RECIBOS ANTERIORES</p>
                    {paidAccounts.map((account) => (
                      <Button
                        key={account.id}
                        variant="outline"
                        onClick={() => void loadReceipt(account.id)}
                      >
                        {account.name}
                        {tables.find((table) => table.id === account.table_id)
                          ? ` · ${tables.find((table) => table.id === account.table_id)?.name}`
                          : ""}{" "}
                        · {new Date(account.paid_at).toLocaleString(business.locale)}
                      </Button>
                    ))}
                  </div>
                )}
              </section>
            )}
            {cash && accountId && (
              <section
                id="sales-current-account"
                className="business-card"
                tabIndex={-1}
                aria-labelledby="sales-current-account-title"
              >
                <div className="business-section-title">
                  <div>
                    <p className="eyebrow">03 / PRODUCTOS</p>
                    <h2 id="sales-current-account-title">Cuenta seleccionada</h2>
                  </div>
                  <Badge variant="outline">{selectedAccount?.name}</Badge>
                </div>
                <div className="sales-products">
                  {products.map((product) => (
                    <button
                      type="button"
                      key={product.id}
                      className={`sales-product${selectedProduct === product.id ? " selected" : ""}`}
                      onClick={() => setSelectedProduct(product.id)}
                    >
                      <strong>{product.name}</strong>
                      <span>{product.sale_mode === "amount" ? "Por importe" : "Por cantidad"}</span>
                      <b>
                        {formatMinorUnits(
                          BigInt(product.price_minor_units),
                          business.currency,
                          business.locale,
                        )}
                      </b>
                    </button>
                  ))}
                </div>
                {selectedCapacity && (
                  <p className="small-note">
                    Cupo de este celular para {selected?.name}:{" "}
                    {selectedCapacity.available_quantity} disponibles ·{" "}
                    {selectedCapacity.reserved_quantity} reservadas.
                  </p>
                )}
                {accountHasOtherDeviceControlledSales && (
                  <p className="small-note" role="status">
                    La copia puede estar incompleta. Este celular solo puede continuar usando sus
                    propios cupos.
                  </p>
                )}
                {selected && selectedAccount?.status !== "paid" && (
                  <form className="sales-add" onSubmit={(event) => void addItem(event)}>
                    <FieldGroup>
                      {selected.sale_mode === "quantity" ? (
                        <Field>
                          <FieldLabel htmlFor="product-quantity">
                            Cantidad de {selected.name}
                          </FieldLabel>
                          <Input
                            id="product-quantity"
                            type="number"
                            min="1"
                            step="1"
                            value={quantity}
                            onChange={(event) => setQuantity(event.target.value)}
                          />
                        </Field>
                      ) : (
                        <Field>
                          <FieldLabel htmlFor="product-amount">
                            Importe de {selected.name} ({business.currency})
                          </FieldLabel>
                          <Input
                            id="product-amount"
                            inputMode="decimal"
                            value={amount}
                            onChange={(event) => setAmount(event.target.value)}
                            placeholder="Ej. 2000"
                          />
                        </Field>
                      )}
                      <Field>
                        <FieldLabel htmlFor="item-service-status">Estado del producto</FieldLabel>
                        <select
                          id="item-service-status"
                          value={lineServiceStatus}
                          onChange={(event) =>
                            setLineServiceStatus(event.target.value as "delivered" | "pending")
                          }
                        >
                          <option value="delivered" disabled={paymentTiming === "before_service"}>
                            Ya entregado
                          </option>
                          <option value="pending">Por preparar</option>
                        </select>
                        <p className="small-note">
                          {paymentTiming === "before_service"
                            ? "Cobra antes de entregar; los productos quedan por preparar."
                            : "Entrega todos los productos antes de cobrar."}
                        </p>
                      </Field>
                      <Button
                        type="button"
                        disabled={
                          working ||
                          Boolean(
                            selectedCapacity &&
                            selectedCapacity.available_quantity < Number(quantity),
                          )
                        }
                        onClick={(event) => void addItem(event as unknown as FormEvent)}
                      >
                        Añadir producto
                      </Button>
                    </FieldGroup>
                  </form>
                )}
                {selectedAccount?.status === "open" && selectedAccount.table_id && (
                  <div className="member-card">
                    <h3>Separar productos sin cobrar</h3>
                    <FieldGroup>
                      <Field>
                        <FieldLabel htmlFor="transfer-destination">Cuenta de destino</FieldLabel>
                        <select
                          id="transfer-destination"
                          value={transferDestinationId}
                          onChange={(event) => setTransferDestinationId(event.target.value)}
                        >
                          <option value="">Selecciona cuenta</option>
                          {accounts
                            .filter(
                              (account) =>
                                account.status !== "paid" &&
                                account.id !== selectedAccount.id &&
                                account.table_id === selectedAccount.table_id,
                            )
                            .map((account) => (
                              <option key={account.id} value={account.id}>
                                {account.name}
                              </option>
                            ))}
                        </select>
                      </Field>
                      {items.find((item) => item.id === transferItemId)?.sale_mode ===
                        "quantity" && (
                        <Field>
                          <FieldLabel htmlFor="transfer-quantity">Cantidad a trasladar</FieldLabel>
                          <Input
                            id="transfer-quantity"
                            type="number"
                            min="1"
                            max={items.find((item) => item.id === transferItemId)?.quantity ?? 1}
                            value={transferQuantity}
                            onChange={(event) => setTransferQuantity(event.target.value)}
                          />
                        </Field>
                      )}
                      <p className="small-note">
                        El importe registrado se reparte entre origen y destino. El último traslado
                        conserva el saldo exacto.
                      </p>
                      <Button
                        type="button"
                        disabled={working || !transferItemId || !transferDestinationId}
                        onClick={() => {
                          const item = items.find((candidate) => candidate.id === transferItemId);
                          if (item) void moveItem(item);
                        }}
                      >
                        Trasladar producto
                      </Button>
                    </FieldGroup>
                  </div>
                )}
                {selectedAccount?.service_tracking_at_open && (
                  <div className="member-card">
                    <h3>Preparación de esta cuenta</h3>
                    <p>
                      Marca cantidades listas y registra cada entrega por separado. Sin conexión,
                      los cambios quedan locales hasta sincronizar.
                    </p>
                    <Field>
                      <FieldLabel htmlFor="service-quantity">Cantidad del movimiento</FieldLabel>
                      <Input
                        id="service-quantity"
                        type="number"
                        min="1"
                        step="1"
                        value={serviceQuantity}
                        onChange={(event) => setServiceQuantity(event.target.value)}
                      />
                    </Field>
                    {items.map((item) => {
                      const units = item.quantity ?? 1;
                      const ready = item.ready_quantity ?? 0;
                      const delivered =
                        item.delivered_quantity ??
                        (item.service_status === "delivered" ? units : 0);
                      const pending = units - ready - delivered;
                      return (
                        <article key={`service-${item.id}`} className="member-card">
                          <strong>{item.product_name}</strong>
                          <p>
                            Pendientes {Math.max(0, pending)} · Listas {ready} · Entregadas{" "}
                            {delivered}
                            {pending < 0 ? ` · Excedente ${Math.abs(pending)}` : ""}
                          </p>
                          <div className="sales-actions">
                            <Button
                              type="button"
                              variant="outline"
                              disabled={working || pending <= 0}
                              onClick={() => void markPrepared(item)}
                            >
                              Marcar listas
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              disabled={
                                working ||
                                ready < Number(serviceQuantity) ||
                                (paymentTiming === "before_service" &&
                                  selectedAccount?.status !== "paid")
                              }
                              onClick={() => void markDelivered(item)}
                            >
                              Marcar entregadas
                            </Button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
                <Separator />
                <ul className="sales-lines">
                  {items.map((item) => (
                    <li key={item.id}>
                      <span>
                        {item.quantity ? `${item.quantity} × ` : ""}
                        {item.product_name} ·{" "}
                        {item.service_status === "delivered" ? "Entregado" : "Por preparar"}
                      </span>
                      <strong>
                        {formatMinorUnits(
                          BigInt(item.line_total_minor_units),
                          business.currency,
                          business.locale,
                        )}
                      </strong>
                      {!selectedAccount?.service_tracking_at_open &&
                        item.service_status === "pending" && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={
                              working ||
                              (paymentTiming === "before_service" &&
                                selectedAccount?.status !== "paid")
                            }
                            onClick={() => void markDelivered(item)}
                          >
                            Marcar entregado
                          </Button>
                        )}
                      {selectedAccount?.status === "open" && selectedAccount.table_id && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={working}
                          onClick={() => {
                            setTransferItemId(item.id);
                            setTransferQuantity(String(item.quantity ?? 1));
                          }}
                        >
                          Separar
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
                <div className="sales-total">
                  <span>Total</span>
                  <strong>{totalLabel}</strong>
                </div>
                {items.length > 0 && selectedAccount?.status !== "paid" && (
                  <form className="sales-pay" onSubmit={(event) => void pay(event)}>
                    <FieldGroup>
                      {cashEntryMode === "exact" ? (
                        <p className="small-note">
                          Cobro rápido configurado: recibe exactamente {totalLabel}.
                        </p>
                      ) : (
                        <Field>
                          <FieldLabel htmlFor="cash-received">
                            Efectivo recibido ({business.currency})
                          </FieldLabel>
                          <Input
                            id="cash-received"
                            inputMode="decimal"
                            value={received}
                            onChange={(event) => setReceived(event.target.value)}
                            placeholder={totalLabel}
                            required
                          />
                        </Field>
                      )}
                      <div className="sales-actions">
                        {cashEntryMode === "received" && (
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => setReceived(exactPaymentInput)}
                          >
                            Efectivo exacto · {totalLabel}
                          </Button>
                        )}
                        <Button
                          type="button"
                          disabled={working}
                          onClick={(event) => void pay(event as unknown as FormEvent)}
                        >
                          Cobrar cuenta completa
                        </Button>
                      </div>
                    </FieldGroup>
                  </form>
                )}
                {items.length === 0 && (
                  <FieldGroup>
                    <Field>
                      <FieldLabel htmlFor="cancel-reason">
                        Motivo de cancelación sin cobro
                      </FieldLabel>
                      <Input
                        id="cancel-reason"
                        value={cancelReason}
                        onChange={(event) => setCancelReason(event.target.value)}
                        maxLength={500}
                      />
                    </Field>
                    <Button
                      variant="outline"
                      disabled={working || !cancelReason.trim()}
                      onClick={() => void cancelEmptyAccount()}
                    >
                      Cancelar cuenta sin cobro
                    </Button>
                  </FieldGroup>
                )}
              </section>
            )}
            {isOnline &&
              ((localPerson?.permissions["operations.review"] &&
                (unverifiedReviews.length > 0 ||
                  unverifiedReviewHistory.length > 0 ||
                  timeReviews.length > 0 ||
                  timeReviewHistory.length > 0 ||
                  cashReviewHistory.length > 0 ||
                  refundReviews.length > 0 ||
                  refundReviewHistory.length > 0)) ||
                (localPerson?.permissions["cash.open"] && pendingCashReviews.length > 0)) && (
                <section className="business-card">
                  <h2>Por revisar</h2>
                  {localPerson?.permissions["operations.review"] &&
                    isOnline &&
                    (unverifiedReviews.length > 0 || unverifiedReviewHistory.length > 0) && (
                      <div>
                        <h3>Operaciones no verificadas</h3>
                        <p>
                          Operaciones creadas después de revocar o vencer el celular. Aprobar o
                          corregir requiere también el permiso de la operación; rechazar conserva el
                          registro y el motivo.
                        </p>
                        {unverifiedReviews.map((operation) => (
                          <article key={operation.operation_id} className="member-card">
                            <strong>
                              {operation.source} · {operation.actor} ·{" "}
                              {operation.device_name ?? operation.device_id}
                            </strong>
                            <p>
                              Operado{" "}
                              {new Date(operation.recorded_at).toLocaleString(business.locale)} ·
                              recibido{" "}
                              {new Date(operation.received_at).toLocaleString(business.locale)} ·
                              Estado:{" "}
                              {operation.status === "pending"
                                ? "pendiente"
                                : operation.status === "accepted"
                                  ? "aceptada para sincronizar"
                                  : "corregida para sincronizar"}
                            </p>
                            <dl>
                              {Object.entries(operation.payload).map(([key, value]) => (
                                <div key={key}>
                                  <dt>{unverifiedFieldLabels[key] ?? key}</dt>
                                  <dd>
                                    {typeof value === "string" ? value : JSON.stringify(value)}
                                  </dd>
                                </div>
                              ))}
                            </dl>
                            {operation.review_reason && (
                              <p>Decisión anterior: {operation.review_reason}</p>
                            )}
                            {(unverifiedCorrectionFields[operation.source] ?? []).map((field) => (
                              <Field key={field.key}>
                                <FieldLabel
                                  htmlFor={`unverified-correction-${operation.operation_id}-${field.key}`}
                                >
                                  {field.label}
                                </FieldLabel>
                                {field.type === "select" ? (
                                  <select
                                    id={`unverified-correction-${operation.operation_id}-${field.key}`}
                                    value={
                                      unverifiedCorrectionValues[operation.operation_id]?.[
                                        field.key
                                      ] ??
                                      (operation.payload[field.key] === null
                                        ? ""
                                        : String(operation.payload[field.key] ?? ""))
                                    }
                                    onChange={(event) =>
                                      setUnverifiedCorrectionValues((current) => ({
                                        ...current,
                                        [operation.operation_id]: {
                                          ...current[operation.operation_id],
                                          [field.key]: event.target.value,
                                        },
                                      }))
                                    }
                                  >
                                    <option value="">Conservar valor</option>
                                    {field.options?.map((option) => (
                                      <option key={option.value} value={option.value}>
                                        {option.label}
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  <Input
                                    id={`unverified-correction-${operation.operation_id}-${field.key}`}
                                    type={field.type}
                                    value={
                                      unverifiedCorrectionValues[operation.operation_id]?.[
                                        field.key
                                      ] ??
                                      (operation.payload[field.key] === null
                                        ? ""
                                        : String(operation.payload[field.key] ?? ""))
                                    }
                                    onChange={(event) =>
                                      setUnverifiedCorrectionValues((current) => ({
                                        ...current,
                                        [operation.operation_id]: {
                                          ...current[operation.operation_id],
                                          [field.key]: event.target.value,
                                        },
                                      }))
                                    }
                                  />
                                )}
                              </Field>
                            ))}
                            <FieldGroup>
                              <Field>
                                <FieldLabel htmlFor={`unverified-reason-${operation.operation_id}`}>
                                  Motivo
                                </FieldLabel>
                                <Input
                                  id={`unverified-reason-${operation.operation_id}`}
                                  value={unverifiedReviewReasons[operation.operation_id] ?? ""}
                                  onChange={(event) =>
                                    setUnverifiedReviewReasons((current) => ({
                                      ...current,
                                      [operation.operation_id]: event.target.value,
                                    }))
                                  }
                                  maxLength={500}
                                />
                              </Field>
                              <div className="sales-actions">
                                <Button
                                  type="button"
                                  variant="outline"
                                  disabled={
                                    working ||
                                    !unverifiedReviewReasons[operation.operation_id]?.trim()
                                  }
                                  onClick={() =>
                                    void reviewUnverifiedOperation(operation, "rejected")
                                  }
                                >
                                  Rechazar
                                </Button>
                                {(unverifiedCorrectionFields[operation.source] ?? []).length >
                                  0 && (
                                  <Button
                                    type="button"
                                    variant="outline"
                                    disabled={
                                      working ||
                                      !unverifiedReviewReasons[operation.operation_id]?.trim() ||
                                      !localPerson.permissions[
                                        operation.source === "account" ||
                                        operation.source === "item" ||
                                        operation.source === "delivery" ||
                                        operation.source === "cancel"
                                          ? "orders.write"
                                          : "cash.collect"
                                      ]
                                    }
                                    onClick={() =>
                                      void reviewUnverifiedOperation(operation, "corrected")
                                    }
                                  >
                                    Corregir y sincronizar
                                  </Button>
                                )}
                                <Button
                                  type="button"
                                  disabled={
                                    working ||
                                    !unverifiedReviewReasons[operation.operation_id]?.trim() ||
                                    !localPerson.permissions[
                                      operation.source === "account" ||
                                      operation.source === "item" ||
                                      operation.source === "delivery" ||
                                      operation.source === "cancel"
                                        ? "orders.write"
                                        : "cash.collect"
                                    ]
                                  }
                                  onClick={() =>
                                    void reviewUnverifiedOperation(operation, "accepted")
                                  }
                                >
                                  Aceptar para sincronizar
                                </Button>
                              </div>
                            </FieldGroup>
                          </article>
                        ))}
                        {unverifiedReviewHistory.length > 0 && (
                          <div className="sales-history">
                            <p className="eyebrow">HISTORIAL DE OPERACIONES</p>
                            {unverifiedReviewHistory.map((entry) => (
                              <p key={`${entry.operation_id}:${entry.reviewed_at}`}>
                                {entry.source} · {entry.operation_id.slice(0, 8)} · {entry.decision}{" "}
                                · {entry.reason} · {entry.reviewed_by} ({entry.permission}) ·{" "}
                                {new Date(entry.reviewed_at).toLocaleString(business.locale)}
                              </p>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  {localPerson?.permissions["operations.review"] &&
                    isOnline &&
                    (timeReviews.length > 0 || timeReviewHistory.length > 0) && (
                      <div>
                        <h3>Horas dudosas</h3>
                        <p>
                          El celular aporta la hora declarada; el servidor conserva la hora de
                          recepción. Una diferencia superior a cinco minutos o una operación que cae
                          en una jornada ya cerrada requiere revisión.
                        </p>
                        {timeReviews.map((operation) => (
                          <article
                            key={`${operation.source}:${operation.operation_id}`}
                            className="member-card"
                          >
                            <strong>
                              {operation.source} · {operation.actor} · {operation.device_id}
                            </strong>
                            <p>
                              Operado{" "}
                              {new Date(operation.recorded_at).toLocaleString(business?.locale)} ·
                              recibido{" "}
                              {new Date(operation.received_at).toLocaleString(business?.locale)} ·
                              jornada {operation.operational_day}
                            </p>
                            <FieldGroup>
                              <Field>
                                <FieldLabel htmlFor={`review-reason-${operation.operation_id}`}>
                                  Motivo
                                </FieldLabel>
                                <Input
                                  id={`review-reason-${operation.operation_id}`}
                                  value={timeReviewReason}
                                  onChange={(event) => setTimeReviewReason(event.target.value)}
                                  maxLength={500}
                                />
                              </Field>
                              <Field>
                                <FieldLabel htmlFor={`review-time-${operation.operation_id}`}>
                                  Hora corregida
                                </FieldLabel>
                                <Input
                                  id={`review-time-${operation.operation_id}`}
                                  type="datetime-local"
                                  value={
                                    reviewTimes[`${operation.source}:${operation.operation_id}`] ??
                                    ""
                                  }
                                  onChange={(event) => {
                                    const key = `${operation.source}:${operation.operation_id}`;
                                    setReviewTimes((current) => ({
                                      ...current,
                                      [key]: event.target.value,
                                    }));
                                  }}
                                />
                              </Field>
                              <div className="sales-actions">
                                <Button
                                  type="button"
                                  variant="outline"
                                  disabled={working || !timeReviewReason.trim()}
                                  onClick={() => void reviewOperationTime(operation, "accepted")}
                                >
                                  Confirmar hora recibida
                                </Button>
                                <Button
                                  type="button"
                                  disabled={
                                    working ||
                                    !timeReviewReason.trim() ||
                                    !reviewTimes[`${operation.source}:${operation.operation_id}`]
                                  }
                                  onClick={() => void reviewOperationTime(operation, "corrected")}
                                >
                                  Corregir hora
                                </Button>
                              </div>
                            </FieldGroup>
                          </article>
                        ))}
                        {timeReviewHistory.length > 0 && (
                          <div className="sales-history">
                            <p className="eyebrow">HISTORIAL DE REVISIÓN</p>
                            {timeReviewHistory.map((entry) => (
                              <p key={`${entry.source}:${entry.operation_id}:${entry.reviewed_at}`}>
                                {entry.source} · {entry.operation_id.slice(0, 8)} ·{" "}
                                {entry.decision === "accepted"
                                  ? "Hora confirmada"
                                  : "Hora corregida"}{" "}
                                ·{" "}
                                {new Date(entry.previous_recorded_at).toLocaleString(
                                  business?.locale,
                                )}
                                {entry.corrected_recorded_at
                                  ? ` → ${new Date(entry.corrected_recorded_at).toLocaleString(business?.locale)}`
                                  : ""}{" "}
                                · {entry.reason} · {entry.reviewed_by} ({entry.permission}) ·{" "}
                                {new Date(entry.reviewed_at).toLocaleString(business?.locale)}
                              </p>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  {(localPerson?.permissions["cash.open"] ||
                    localPerson?.permissions["operations.review"]) &&
                    isOnline &&
                    pendingCashReviews.length > 0 && (
                      <div>
                        <h3>Cierres incompletos por celular perdido</h3>
                        <p>
                          Estas cajas admiten operaciones no verificadas de celulares perdidos y no
                          se consideran completas.
                        </p>
                        {pendingCashReviews.map((review) => (
                          <article key={review.register_id} className="member-card">
                            <strong>
                              Caja {review.register_id.slice(0, 8)} · cerrada{" "}
                              {new Date(review.closed_at).toLocaleString(business?.locale)}
                            </strong>
                            <p>
                              Celulares: {review.unresolved_device_ids.join(", ")} · diferencia
                              registrada{" "}
                              {formatMinorUnits(
                                BigInt(review.difference_minor_units),
                                business!.currency,
                                business!.locale,
                              )}
                            </p>
                            <p>Motivo del cierre: {review.reason}</p>
                            {localPerson?.permissions["operations.review"] && (
                              <FieldGroup>
                                <Field>
                                  <FieldLabel htmlFor={`cash-review-reason-${review.register_id}`}>
                                    Motivo de declarar irrecuperables las operaciones
                                  </FieldLabel>
                                  <Input
                                    id={`cash-review-reason-${review.register_id}`}
                                    value={cashReviewReason}
                                    onChange={(event) => setCashReviewReason(event.target.value)}
                                    maxLength={500}
                                  />
                                </Field>
                                <Button
                                  type="button"
                                  variant="outline"
                                  disabled={working || !cashReviewReason.trim()}
                                  onClick={() => void resolveCashReview(review)}
                                >
                                  Declarar operaciones irrecuperables
                                </Button>
                              </FieldGroup>
                            )}
                          </article>
                        ))}
                      </div>
                    )}
                  {localPerson?.permissions["operations.review"] &&
                    isOnline &&
                    cashReviewHistory.length > 0 && (
                      <div>
                        <h3>Historial de cierres</h3>
                        {cashReviewHistory.map((entry) => (
                          <p key={`${entry.register_id}:${entry.reviewed_at}`}>
                            Caja {entry.register_id.slice(0, 8)} · irrecuperable · {entry.reason} ·{" "}
                            {entry.reviewed_by} ({entry.permission}) ·{" "}
                            {new Date(entry.reviewed_at).toLocaleString(business?.locale)}
                          </p>
                        ))}
                      </div>
                    )}
                  {localPerson?.permissions["operations.review"] &&
                    isOnline &&
                    (refundReviews.length > 0 || refundReviewHistory.length > 0) && (
                      <div>
                        <h3>Conflictos de reembolso</h3>
                        <p>
                          Elige si se registró dos veces el mismo movimiento o si ocurrieron dos
                          devoluciones físicas. Resolver requiere permiso para revisar y para
                          conciliar efectivo.
                          {!localPerson.permissions["cash.collect"]
                            ? " Tu rol puede consultar, pero no conciliar efectivo."
                            : ""}
                        </p>
                        {refundReviews.map((review) => (
                          <article key={review.payment_id} className="member-card">
                            <strong>
                              {review.account_name} · cobro {review.payment_id.slice(0, 8)}
                            </strong>
                            {review.refunds.map((refund) => (
                              <p key={refund.operation_id}>
                                {formatMinorUnits(
                                  BigInt(refund.amount_minor_units),
                                  business.currency,
                                  business.locale,
                                )}{" "}
                                · {refund.reason} · {refund.actor} · {refund.device_id} · Operado{" "}
                                {new Date(refund.recorded_at).toLocaleString(business.locale)} ·
                                recibido{" "}
                                {new Date(refund.received_at).toLocaleString(business.locale)}
                              </p>
                            ))}
                            <FieldGroup>
                              <Field>
                                <FieldLabel htmlFor={`refund-review-reason-${review.payment_id}`}>
                                  Motivo
                                </FieldLabel>
                                <Input
                                  id={`refund-review-reason-${review.payment_id}`}
                                  value={refundReviewReason}
                                  onChange={(event) => setRefundReviewReason(event.target.value)}
                                  maxLength={500}
                                />
                              </Field>
                              <div className="sales-actions">
                                {review.refunds.map((refund) => (
                                  <Button
                                    key={refund.operation_id}
                                    type="button"
                                    variant="outline"
                                    disabled={
                                      working ||
                                      !localPerson.permissions["cash.collect"] ||
                                      !refundReviewReason.trim()
                                    }
                                    onClick={() =>
                                      void reviewRefundConflict(
                                        review,
                                        "duplicate",
                                        refund.operation_id,
                                      )
                                    }
                                  >
                                    Duplicado: excluir {refund.operation_id.slice(0, 8)}
                                  </Button>
                                ))}
                                <Button
                                  type="button"
                                  disabled={
                                    working ||
                                    !localPerson.permissions["cash.collect"] ||
                                    !refundReviewReason.trim()
                                  }
                                  onClick={() =>
                                    void reviewRefundConflict(review, "two_returns", null)
                                  }
                                >
                                  Fueron dos devoluciones
                                </Button>
                              </div>
                            </FieldGroup>
                          </article>
                        ))}
                        {refundReviewHistory.length > 0 && (
                          <div className="sales-history">
                            <p className="eyebrow">HISTORIAL DE CONCILIACIÓN</p>
                            {refundReviewHistory.map((entry) => (
                              <p key={`${entry.payment_id}:${entry.reviewed_at}`}>
                                {entry.payment_id.slice(0, 8)} ·{" "}
                                {entry.outcome === "duplicate"
                                  ? "Se identificó un registro duplicado"
                                  : "Dos devoluciones físicas"}{" "}
                                · {entry.reason} · {entry.reviewed_by} ({entry.permission}) ·{" "}
                                {new Date(entry.reviewed_at).toLocaleString(business.locale)}
                              </p>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                </section>
              )}
            {isOnline &&
              localPerson?.permissions["operations.review"] &&
              accountPaymentConflicts.length > 0 && (
                <section className="business-card">
                  <h2>Conflictos de cobro por cuenta</h2>
                  <p>
                    La nube ya conserva un cobro y este celular intentó registrar otro. Confirma si
                    fue un reintento duplicado o si también se recibió efectivo. No se genera un
                    reembolso automático.
                  </p>
                  {accountPaymentConflicts.map((conflict) => (
                    <article className="member-card" key={conflict.operation_id}>
                      <strong>
                        {conflict.account_name}
                        {conflict.table_id
                          ? ` · mesa ${tables.find((table) => table.id === conflict.table_id)?.name ?? "asignada"}`
                          : ""}
                      </strong>
                      <p>
                        Nube:{" "}
                        {formatMinorUnits(
                          BigInt(conflict.account_total_minor_units),
                          business.currency,
                          business.locale,
                        )}{" "}
                        · Efectivo declarado en este celular:{" "}
                        {formatMinorUnits(
                          BigInt(conflict.received_minor_units),
                          business.currency,
                          business.locale,
                        )}{" "}
                        · {conflict.actor} · {conflict.device_id}
                      </p>
                      {conflict.status === "pending" ? (
                        <>
                          <Field>
                            <FieldLabel
                              htmlFor={`payment-conflict-reason-${conflict.operation_id}`}
                            >
                              Motivo de la conciliación
                            </FieldLabel>
                            <Input
                              id={`payment-conflict-reason-${conflict.operation_id}`}
                              value={accountPaymentConflictReasons[conflict.operation_id] ?? ""}
                              onChange={(event) =>
                                setAccountPaymentConflictReasons((current) => ({
                                  ...current,
                                  [conflict.operation_id]: event.target.value,
                                }))
                              }
                              maxLength={500}
                            />
                          </Field>
                          <div className="sales-actions">
                            <Button
                              type="button"
                              variant="outline"
                              disabled={
                                working ||
                                !accountPaymentConflictReasons[conflict.operation_id]?.trim()
                              }
                              onClick={() =>
                                void reviewAccountPaymentConflict(conflict, "duplicate")
                              }
                            >
                              Fue un reintento duplicado
                            </Button>
                            <Button
                              type="button"
                              disabled={
                                working ||
                                !accountPaymentConflictReasons[conflict.operation_id]?.trim() ||
                                !localPerson.permissions["cash.collect"]
                              }
                              onClick={() =>
                                void reviewAccountPaymentConflict(conflict, "two_collections")
                              }
                            >
                              Se recibió dos veces
                            </Button>
                          </div>
                        </>
                      ) : (
                        <p>
                          Resuelto:{" "}
                          {conflict.outcome === "duplicate"
                            ? "reintento duplicado; sin entrada adicional"
                            : "dos cobros físicos; entrada adicional registrada"}{" "}
                          · {conflict.reason}
                        </p>
                      )}
                    </article>
                  ))}
                </section>
              )}
            {receipt && (
              <section className="business-card receipt">
                <div className="business-section-title">
                  <div>
                    <p className="eyebrow">RECIBO INTERNO</p>
                    <h2>
                      <ReceiptText aria-hidden="true" /> {receipt.business.name}
                    </h2>
                  </div>
                  <Badge variant={receipt.syncStatus === "pending" ? "outline" : "secondary"}>
                    {receipt.syncStatus === "pending"
                      ? "Cobrado · pendiente de sincronizar"
                      : "Cobrado"}
                  </Badge>
                </div>
                <p>
                  {receipt.account.name} · Cobrado{" "}
                  {new Date(receipt.paidAt).toLocaleString(business.locale)}
                </p>
                <ul className="sales-lines">
                  {receipt.items.map((item) => (
                    <li key={item.id}>
                      <span>
                        {item.quantity ? `${item.quantity} × ` : ""}
                        {item.product_name}
                      </span>
                      <strong>
                        {formatMinorUnits(
                          BigInt(item.line_total_minor_units),
                          receipt.business.currency,
                          receipt.business.locale,
                        )}
                      </strong>
                    </li>
                  ))}
                </ul>
                <Separator />
                <p>
                  Total{" "}
                  <strong>
                    {formatMinorUnits(
                      BigInt(receipt.payment.total_minor_units),
                      receipt.business.currency,
                      receipt.business.locale,
                    )}
                  </strong>
                </p>
                <p>
                  Recibido{" "}
                  {formatMinorUnits(
                    BigInt(receipt.payment.received_minor_units),
                    receipt.business.currency,
                    receipt.business.locale,
                  )}{" "}
                  · Cambio{" "}
                  {formatMinorUnits(
                    BigInt(receipt.payment.change_minor_units),
                    receipt.business.currency,
                    receipt.business.locale,
                  )}
                </p>
                <p className="small-note">
                  Responsable: {receipt.issuer} · Reemitir este recibo no crea otro cobro.
                </p>
                <div className="sales-actions">
                  {receipt.syncStatus !== "pending" && (
                    <Button variant="outline" onClick={() => void loadReceipt(receiptAccountId)}>
                      Consultar de nuevo
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    onClick={() => {
                      setLinkedFrom(receiptAccountId);
                      setSelectedTableId(receipt.account.table_id ?? "");
                      setAccountName(`${receipt.account.name} · continuación`);
                      setNotice("Escribe y abre la nueva cuenta vinculada al consumo anterior.");
                    }}
                  >
                    Nueva cuenta vinculada
                  </Button>
                </div>
              </section>
            )}
            {receipt && (
              <section className="business-card">
                <h2>Correcciones y devoluciones</h2>
                {(receipt.refunds?.length ?? 0) > 0 && (
                  <div className="sales-history">
                    <p className="eyebrow">REEMBOLSOS REGISTRADOS</p>
                    {refundReviews.some((review) => review.payment_id === receipt.payment.id) && (
                      <p role="status">
                        Reembolsos de más de un celular: requieren revisión humana.
                      </p>
                    )}
                    {receipt.refunds?.map((refund) => (
                      <p key={refund.id}>
                        {formatMinorUnits(
                          BigInt(refund.amount_minor_units),
                          business.currency,
                          business.locale,
                        )}{" "}
                        · {refund.reason} · {refund.actor} ({refund.permission}) · Celular{" "}
                        {refund.device_id} · Operado{" "}
                        {new Date(refund.recorded_at).toLocaleString(business.locale)} · Recibido{" "}
                        {new Date(refund.created_at).toLocaleString(business.locale)}
                        {receiptRefundReview?.outcome === "duplicate" &&
                        receiptRefundReview.duplicate_refund_id === refund.id
                          ? " · Duplicado conciliado, excluido del saldo de caja"
                          : ""}
                      </p>
                    ))}
                  </div>
                )}
                {(receipt.corrections?.length ?? 0) > 0 && (
                  <div className="sales-history">
                    <p className="eyebrow">CORRECCIONES DEL REGISTRO</p>
                    {receipt.corrections?.map((correction) => (
                      <p key={`${correction.created_at}-${correction.received_minor_units}`}>
                        Recibido corregido:{" "}
                        {formatMinorUnits(
                          BigInt(correction.received_minor_units),
                          business.currency,
                          business.locale,
                        )}{" "}
                        · {correction.reason} · {correction.actor} ({correction.permission}) ·
                        Celular {correction.device_id} · Operado{" "}
                        {new Date(correction.recorded_at).toLocaleString(business.locale)} ·
                        Recibido {new Date(correction.created_at).toLocaleString(business.locale)}
                      </p>
                    ))}
                  </div>
                )}
                {(receipt.cancellations?.length ?? 0) > 0 && (
                  <div className="sales-history">
                    <p className="eyebrow">PRODUCTOS CANCELADOS</p>
                    {receipt.cancellations?.map((cancellation) => (
                      <p key={cancellation.id ?? cancellation.item_id}>
                        {
                          receipt.items.find((item) => item.id === cancellation.item_id)
                            ?.product_name
                        }{" "}
                        · {cancellation.reason} · {cancellation.actor} ({cancellation.permission}) ·
                        Celular {cancellation.device_id} · Operado{" "}
                        {new Date(cancellation.recorded_at).toLocaleString(business.locale)} ·
                        Recibido {new Date(cancellation.created_at).toLocaleString(business.locale)}
                      </p>
                    ))}
                  </div>
                )}
                {cash && business.refund_mode !== "disabled" && (
                  <form onSubmit={(event) => void submitRefund(event)}>
                    <FieldGroup>
                      <Field>
                        <FieldLabel htmlFor="refund-item">Qué se devuelve</FieldLabel>
                        <select
                          id="refund-item"
                          value={refundItemId}
                          onChange={(event) => setRefundItemId(event.target.value)}
                        >
                          <option value="">Cobro total pendiente de devolución</option>
                          {business.refund_mode === "total_and_items" &&
                            receipt.items.map((item) => (
                              <option key={item.id} value={item.id}>
                                {item.product_name}
                                {item.sale_mode === "amount"
                                  ? " · línea completa"
                                  : item.quantity
                                    ? ` · hasta ${item.quantity}`
                                    : ""}
                              </option>
                            ))}
                        </select>
                      </Field>
                      {refundItemId &&
                        receipt.items.find((item) => item.id === refundItemId)?.sale_mode ===
                          "quantity" && (
                          <Field>
                            <FieldLabel htmlFor="refund-quantity">Cantidad</FieldLabel>
                            <Input
                              id="refund-quantity"
                              type="number"
                              min="1"
                              max={
                                receipt.items.find((item) => item.id === refundItemId)?.quantity ??
                                1
                              }
                              value={refundQuantity}
                              onChange={(event) => setRefundQuantity(event.target.value)}
                            />
                          </Field>
                        )}
                      <Field>
                        <FieldLabel htmlFor="refund-reason">Motivo del reembolso</FieldLabel>
                        <Input
                          id="refund-reason"
                          value={refundReason}
                          onChange={(event) => setRefundReason(event.target.value)}
                          maxLength={500}
                          required
                        />
                      </Field>
                      {!isOnline && (
                        <p className="small-note">
                          El cobro está guardado en este celular; otro celular podría haberlo
                          reembolsado. Se comprobará al sincronizar.
                        </p>
                      )}
                      <Button
                        type="submit"
                        disabled={
                          working ||
                          (receipt.syncStatus === "pending" && isOnline) ||
                          accountPaymentConflicts.some(
                            (conflict) =>
                              conflict.payment_id === receipt.payment.id &&
                              conflict.status === "pending",
                          )
                        }
                      >
                        Reembolsar en efectivo
                      </Button>
                    </FieldGroup>
                  </form>
                )}
                <form onSubmit={(event) => void submitCorrection(event)}>
                  <FieldGroup>
                    <Field>
                      <FieldLabel htmlFor="correction-received">
                        Efectivo recibido correcto ({business.currency})
                      </FieldLabel>
                      <Input
                        id="correction-received"
                        inputMode="decimal"
                        value={correctionReceived}
                        onChange={(event) => setCorrectionReceived(event.target.value)}
                        required
                      />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="correction-reason">Motivo de la corrección</FieldLabel>
                      <Input
                        id="correction-reason"
                        value={correctionReason}
                        onChange={(event) => setCorrectionReason(event.target.value)}
                        maxLength={500}
                        required
                      />
                    </Field>
                    <p className="small-note">
                      La corrección conserva el cobro original y no registra una salida de caja.
                    </p>
                    <Button
                      type="submit"
                      variant="outline"
                      disabled={working || (receipt.syncStatus === "pending" && isOnline)}
                    >
                      Corregir el registro
                    </Button>
                  </FieldGroup>
                </form>
                <form onSubmit={(event) => void submitItemCancellation(event)}>
                  <FieldGroup>
                    <Field>
                      <FieldLabel htmlFor="cancel-paid-item">
                        Cancelar un producto cobrado
                      </FieldLabel>
                      <select
                        id="cancel-paid-item"
                        value={cancelItemId}
                        onChange={(event) => setCancelItemId(event.target.value)}
                      >
                        <option value="">Selecciona un producto</option>
                        {receipt.items.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.product_name}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="cancel-paid-reason">Motivo de cancelación</FieldLabel>
                      <Input
                        id="cancel-paid-reason"
                        value={cancelItemReason}
                        onChange={(event) => setCancelItemReason(event.target.value)}
                        maxLength={500}
                        required
                      />
                    </Field>
                    {business.refund_mode === "disabled" && (
                      <p className="small-note">
                        No se puede cancelar un producto pagado mientras los reembolsos estén
                        deshabilitados.
                      </p>
                    )}
                    {cancelItemId && (
                      <p className="small-note">
                        {itemFullyRefunded(receipt, cancelItemId)
                          ? "El producto cuenta con reembolso completo."
                          : "Primero registra el reembolso completo permitido del producto."}
                      </p>
                    )}
                    <Button
                      type="submit"
                      variant="outline"
                      disabled={
                        working ||
                        business.refund_mode === "disabled" ||
                        receipt.syncStatus === "pending" ||
                        !cancelItemId ||
                        !receipt.refundItems?.some((refund) => refund.item_id === cancelItemId)
                      }
                    >
                      Cancelar producto cobrado
                    </Button>
                  </FieldGroup>
                </form>
              </section>
            )}
          </>
        )}
        {notice && (
          <Alert role="status" data-tone="success">
            <AlertDescription>{notice}</AlertDescription>
          </Alert>
        )}
        {error && (
          <Alert role="alert" data-tone="error">
            <AlertTitle>Revisa la venta</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
      </main>
    </div>
  );
  const accent = (authorization?.snapshot.business as { accent?: string } | undefined)?.accent;
  return (
    <BusinessFrame
      business={business ? { ...business, accent } : null}
      permissions={localPerson?.permissions}
      active={activeSalesLink}
      operator={localPerson?.email}
      pending={business && actorId ? { count: pendingSalesCount, scope: "ventas" } : undefined}
    >
      {content}
    </BusinessFrame>
  );
}
