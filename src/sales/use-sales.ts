import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";
import type { Session } from "@supabase/supabase-js";
import { createBackendClient, getSessionOrCreateAnonymous } from "@/backend/client";
import {
  currencyScale,
  decimalSeparator as localeDecimalSeparator,
  formatMinorUnits,
  parseMinorUnits,
} from "@/business/money";
import type { BusinessNavigationKey } from "@/business/business-navigation-links";
import { getLocalActiveUser, readLocalAuthorizations } from "@/devices/local-auth";
import type { LocalDeviceAuthorization } from "@/devices/local-auth";
import { refreshDeviceAuthorization } from "@/devices/refresh-authorization";
import { salesStorage } from "./storage";
import { pushPendingSales } from "./sync-sales";
import type { SaleTransfer, SalesCapacity, SalesOperation, SalesSnapshot } from "./storage";
import { allocateTransfer } from "./allocation";
import {
  ZERO,
  type Business,
  type Product,
  type Account,
  type PaidAccount,
  type BusinessTable,
  type Line,
  type CashRegister,
  type ParticipantDevice,
  type CashSummary,
  type PendingCashReview,
  type CashReviewHistory,
  type TimeReview,
  type TimeReviewHistory,
  type RefundReview,
  type RefundReviewHistory,
  type AccountPaymentConflict,
  type UnverifiedOperationReview,
  type UnverifiedOperationHistory,
  type Receipt,
  getDeviceId,
  errorOf,
  unverifiedCorrectionFields,
  minorUnitsInput,
} from "./sales-types";
import "./sales.css";
import { attempt, now } from "@/lib/utils";
import { useOnline } from "@/lib/use-online";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const client = url && key ? createBackendClient(url, key) : null;

/** Shared Sales state: loading, offline cache, sync and the actions that change accounts. */
export function useSales() {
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
  const [cashReviewReason, setCashReviewReason] = useState("");
  const [selectedProduct, setSelectedProduct] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [serviceQuantity, setServiceQuantity] = useState("1");
  const [amount, setAmount] = useState("");
  const [received, setReceived] = useState("");
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [receiptAccountId, setReceiptAccountId] = useState("");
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
    const refreshFailure = await attempt(async () => {
      const refreshed = await refreshDeviceAuthorization(client, authorization);
      if (refreshed) {
        currentAuthorization = refreshed;
        setAuthorization(refreshed);
      }
    });
    if (refreshFailure) {
      setWorking(false);
      setError(`Sincronización detenida: ${errorOf(refreshFailure.cause)}`);
      return;
    }
    const syncFailure = await attempt(async () => {
      await pushPendingSales({
        client,
        business,
        authorization,
        currentAuthorization,
        device,
        actorId,
        onReviewQueueChange: () => setReviewQueueRevision((current) => current + 1),
        onReceipt: (next, nextAccountId) => {
          setReceipt(next);
          if (nextAccountId !== undefined) setReceiptAccountId(nextAccountId);
        },
      });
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

  async function openCash(openingAmount: string) {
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
        const refreshFailure = await attempt(async () => {
          const updated = await refreshDeviceAuthorization(client, authorization);
          if (updated) {
            setAuthorization(updated);
            await reload(business.id, device, actorId);
          }
        });
        if (refreshFailure)
          setError(
            `La caja abrió, pero no se pudo actualizar la copia offline: ${errorOf(refreshFailure.cause)}`,
          );
        setNotice(
          "Caja abierta para los celulares seleccionados. Cada uno sincroniza antes de operar sin conexión.",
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

  return {
    accountHasOtherDeviceControlledSales,
    accountId,
    accountName,
    accountPaymentConflictReasons,
    accountPaymentConflicts,
    accounts,
    activeSalesLink,
    actorId,
    addItem,
    amount,
    attendTableAccount,
    authorization,
    business,
    cancelEmptyAccount,
    cancelItemId,
    cancelItemReason,
    cancelReason,
    cash,
    cashEntryMode,
    cashReviewHistory,
    cashReviewReason,
    cashSummary,
    correctionReason,
    correctionReceived,
    createAccount,
    createTable,
    decimalSeparator,
    device,
    error,
    exactPaymentInput,
    isOnline,
    items,
    lineServiceStatus,
    loadReceipt,
    localPerson,
    markDelivered,
    markPrepared,
    moveItem,
    notice,
    offlineAllowed,
    openCash,
    paidAccounts,
    participantDevices,
    participatingDeviceIds,
    pay,
    paymentTiming,
    pedidosEnabled,
    pendingCashReviews,
    pendingSalesCount,
    products,
    quantity,
    receipt,
    receiptAccountId,
    receiptRefundReview,
    received,
    refundItemId,
    refundQuantity,
    refundReason,
    refundReviewHistory,
    refundReviewReason,
    refundReviews,
    releaseTable,
    reload,
    requirePedidosEnabled,
    resolveCashReview,
    reviewAccountPaymentConflict,
    reviewOperationTime,
    reviewRefundConflict,
    reviewTimes,
    reviewUnverifiedOperation,
    salesCache,
    selectSalesAccount,
    selected,
    selectedAccount,
    selectedCapacity,
    selectedProduct,
    selectedTableId,
    serviceMode,
    serviceQuantity,
    session,
    setAccountName,
    setAccountPaymentConflictReasons,
    setAmount,
    setCancelItemId,
    setCancelItemReason,
    setCancelReason,
    setCashReviewReason,
    setCorrectionReason,
    setCorrectionReceived,
    setError,
    setLineServiceStatus,
    setLinkedFrom,
    setNotice,
    setParticipatingDeviceIds,
    setPendingSalesCount,
    setQuantity,
    setReceived,
    setRefundItemId,
    setRefundQuantity,
    setRefundReason,
    setRefundReviewReason,
    setReviewQueueRevision,
    setReviewTimes,
    setSelectedProduct,
    setSelectedTableId,
    setServiceMode,
    setServiceQuantity,
    setTableName,
    setTimeReviewReason,
    setTransferDestinationId,
    setTransferItemId,
    setTransferQuantity,
    setUnverifiedCorrectionValues,
    setUnverifiedReviewReasons,
    setWorking,
    startTableAccount,
    submitCorrection,
    submitItemCancellation,
    submitRefund,
    syncSales,
    tableName,
    tables,
    timeReviewHistory,
    timeReviewReason,
    timeReviews,
    total,
    totalLabel,
    transferDestinationId,
    transferItemId,
    transferQuantity,
    unverifiedCorrectionValues,
    unverifiedReviewHistory,
    unverifiedReviewReasons,
    unverifiedReviews,
    working,
  };
}
