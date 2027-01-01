import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";
import type { Session } from "@supabase/supabase-js";
import { createBackendClient, getSession } from "@/backend/client";
import {
  currencyScale,
  decimalSeparator as localeDecimalSeparator,
  formatMinorUnits,
  parseMinorUnits,
} from "@/business/money";
import type { BusinessNavigationKey } from "@/business/business-navigation-links";
import { getLocalActiveUser, readLocalAuthorizations } from "@/devices/local-authorization";
import type { LocalDeviceAuthorization } from "@/devices/local-authorization";
import { refreshDeviceAuthorization } from "@/devices/refresh-authorization";
import { salesStorage } from "./storage";
import { pushPendingSales } from "./sync-sales";
import type { SaleTransfer, SalesCapacity, SalesOperation, SalesSnapshot } from "./storage";
import { allocateTransfer, applyTransfer, type TransferState } from "./allocation";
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
  type ReviewQueues,
  type SalesContext,
  getDeviceId,
  errorOf,
  minorUnitsInput,
  cachedReceiptKey,
} from "./sales-model";
import { attempt, now } from "@/lib/utils";
import {
  cashOnly,
  methodLabel,
  readPaymentSettings,
  type PaymentSettings,
  type PaymentVia,
} from "./payment-methods";
import { useOnline } from "@/lib/use-online";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const client = url && key ? createBackendClient(url, key) : null;

export type ItemDraft = {
  product: Product;
  quantity: string;
  amount: string;
  lineServiceStatus: "delivered" | "pending";
  /** Kept by the caller so that retrying a line cannot add it twice. */
  operationId?: string;
};

export type ServiceMove = { item: Line; movement: "prepared" | "delivered"; quantity: string };
/** A whole line (quantity null) or some of its units. */
export type TransferMove = { item: Line; quantity: number | null };

/** Cash entry and payment timing frozen on the account, falling back to the business settings. */
function accountRules(account: Account | undefined, business: Business | null) {
  const serviceTiming =
    (account?.service_mode ?? "counter") === "counter"
      ? business?.counter_payment_timing
      : business?.takeout_payment_timing;
  return {
    cashEntryMode: account?.cash_entry_mode_at_open ?? business?.cash_entry_mode ?? "received",
    paymentTiming: account?.payment_timing_at_open ?? serviceTiming ?? "before_service",
  };
}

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
  const [unverifiedReviews, setUnverifiedReviews] = useState<UnverifiedOperationReview[]>([]);
  const [unverifiedReviewHistory, setUnverifiedReviewHistory] = useState<
    UnverifiedOperationHistory[]
  >([]);
  const [reviewQueueRevision, setReviewQueueRevision] = useState(0);
  const [participantDevices, setParticipantDevices] = useState<ParticipantDevice[]>([]);
  const [participatingDeviceIds, setParticipatingDeviceIds] = useState<string[]>([]);
  const [accountId, setAccountId] = useState("");
  const accountIdRef = useRef(accountId);
  useEffect(() => {
    accountIdRef.current = accountId;
  }, [accountId]);
  const [selectedTableId, setSelectedTableId] = useState("");
  const linkedFrom = useRef<string | null>(null);
  const [accountNameRequest, setAccountNameRequest] = useState<{ name: string } | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [receiptAccountId, setReceiptAccountId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [working, setWorking] = useState(false);
  const isOnline = useOnline();
  const [payment, setPayment] = useState<PaymentSettings>(cashOnly);
  const [pendingSalesCount, setPendingSalesCount] = useState(0);
  const [device] = useState(getDeviceId);
  useEffect(() => {
    const updateActiveLink = () =>
      setActiveSalesLink(window.location.hash === "#mesas" ? "mesas" : "pedidos");
    window.addEventListener("hashchange", updateActiveLink);
    return () => window.removeEventListener("hashchange", updateActiveLink);
  }, []);
  const actorId = authorization ? getLocalActiveUser(authorization.businessId) : null;
  const accountHasOtherDeviceControlledSales = items.some(
    (item) =>
      item.created_device_id &&
      item.created_device_id !== device &&
      salesCache?.capacities?.some((capacity) => capacity.product_id === item.product_id),
  );
  const selectedAccount = accounts.find((account) => account.id === accountId);
  const { cashEntryMode, paymentTiming } = accountRules(selectedAccount, business);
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
    const current = (await salesStorage.readSnapshot(business.id)) ??
      salesCache ?? {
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
    void getSession(client)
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
            "id,name,currency,locale,accent,enabled_modules,cash_entry_mode,counter_payment_timing,takeout_payment_timing,refund_mode,counter_service_tracking,takeout_service_tracking",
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
          setPayment(await readPaymentSettings(client, profile.data.id));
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

  function selectSalesAccount(id: string) {
    setAccountId(id);
    setItems(salesCache?.items[id] ?? []);
    setReceipt(null);
    setReceiptAccountId("");
  }

  function attendTableAccount(id: string) {
    if (id !== accountId) selectSalesAccount(id);
    requestAnimationFrame(() => document.getElementById("sales-current-account")?.focus());
  }

  function startTableAccount(tableId: string) {
    setSelectedTableId(tableId);
    linkedFrom.current = null;
    document.getElementById("account-name")?.focus();
  }

  async function createAccount({
    name,
    serviceMode,
    tableId: requestedTableId,
  }: {
    name: string;
    serviceMode: "counter" | "takeout";
    tableId?: string;
  }): Promise<Account | undefined> {
    let created: Account | undefined;
    if (!requirePedidosEnabled() || !client || !business || !actorId) return;
    const linkedFromId = linkedFrom.current;
    const inheritedTable = linkedFromId
      ? paidAccounts.find(
          (account) => account.id === linkedFromId || account.serverId === linkedFromId,
        )?.table_id
      : null;
    const tableId = requestedTableId || selectedTableId || inheritedTable || null;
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
        name: name.trim(),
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
          linkedFrom: linkedFromId,
          tableId,
        });
        if (!operationId) throw new Error("No se pudo guardar la venta en este celular.");
        const nextAccounts = [...accounts, account];
        setAccounts(nextAccounts);
        setAccountId(id);
        setItems([]);
        setReceipt(null);
        setReceiptAccountId("");
        linkedFrom.current = null;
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
        created = account;
      });
      if (failure) {
        setError(errorOf(failure.cause));
      }
      setWorking(false);
      return created;
    }
    setWorking(true);
    const failure = await attempt(async () => {
      setError("");
      const { data, error: createError } = await client.rpc("create_business_account", {
        p_operation_id: crypto.randomUUID(),
        p_business_id: business.id,
        p_device_id: device,
        p_actor_id: actorId,
        p_name: name.trim(),
        p_service_mode: serviceMode,
        p_linked_from: linkedFromId,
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
        setReceipt(null);
        setReceiptAccountId("");
        linkedFrom.current = null;
        setSelectedTableId(opened.table_id ?? "");
        setTables(nextTables);
        await saveSalesCache({
          accounts: nextAccounts,
          tables: nextTables,
          items: { ...(salesCache?.items ?? {}), [opened.id]: [] },
        });
        setNotice("Cuenta abierta.");
        created = opened;
      }
    });
    if (failure) setError(errorOf(failure.cause));
    setWorking(false);
    return created;
  }

  async function renameAccount(id: string, name: string) {
    if (!requirePedidosEnabled() || !client || !business || !actorId) return;
    const account = accounts.find((entry) => entry.id === id);
    const next = name.trim();
    if (!account || !next || next === account.name) return;
    if (!isOnline && !offlineAllowed()) {
      setError("Este celular no tiene una sesión vigente para cambiar el nombre.");
      return;
    }
    setWorking(true);
    const failure = await attempt(async () => {
      setError("");
      if (isOnline) {
        const { error: renameError } = await client.rpc("rename_business_account", {
          p_business_id: business.id,
          p_device_id: device,
          p_actor_id: actorId,
          p_account_id: account.serverId ?? account.id,
          p_name: next,
        });
        if (renameError) throw renameError;
      } else {
        const operationId = await queueSalesOperation("rename", {
          localAccountId: id,
          name: next,
        });
        if (!operationId) throw new Error("No se pudo guardar el nombre en este celular.");
      }
      const nextAccounts = accounts.map((entry) =>
        entry.id === id ? { ...entry, name: next } : entry,
      );
      setAccounts(nextAccounts);
      await saveSalesCache({ accounts: nextAccounts });
    });
    if (failure) setError(errorOf(failure.cause));
    setWorking(false);
  }

  async function createTable(name: string) {
    let done = false;
    if (!client || !business || !isOnline) {
      setError("Crear una mesa requiere conexión.");
      return;
    }
    setWorking(true);
    const failure = await attempt(async () => {
      setError("");
      const { data, error: createError } = await client.rpc("create_business_table", {
        p_business_id: business.id,
        p_name: name.trim(),
      });
      if (createError) setError(createError.message);
      else {
        const created = data as BusinessTable;
        const nextTables = [...tables, created];
        setTables(nextTables);
        setSelectedTableId(created.id);
        done = true;
        await saveSalesCache({ tables: nextTables });
        setNotice(`${created.name} creada. Puedes abrir varias cuentas en ella.`);
      }
    });
    if (failure) setError(errorOf(failure.cause));
    setWorking(false);
    return done;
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

  async function cancelEmptyAccount(reason: string) {
    let done = false;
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
          reason: reason.trim(),
        });
        if (!operationId) throw new Error("No se pudo guardar la cancelación en este celular.");
        const nextAccounts = accounts.filter((account) => account.id !== accountId);
        setAccounts(nextAccounts);
        setAccountId("");
        setItems([]);
        done = true;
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
        p_reason: reason.trim(),
      });
      if (cancelError) setError(cancelError.message);
      else {
        setAccounts((current) => current.filter((account) => account.id !== accountId));
        setAccountId("");
        setItems([]);
        done = true;
        setNotice("Cuenta cancelada sin cobro. Saldo: 0.");
      }
    });
    if (failure) setError(errorOf(failure.cause));
    setWorking(false);
    return done;
  }

  /** Adds lines to the selected account. Returns how many were saved, in the given order. */
  async function addItems(lines: ItemDraft[]) {
    if (
      !requirePedidosEnabled() ||
      !client ||
      !business ||
      !actorId ||
      !accountId ||
      !lines.length ||
      selectedAccount?.status === "paid"
    )
      return 0;
    const parsed: Array<ItemDraft & { units: number | null; minor: string | null }> = [];
    for (const line of lines) {
      let units: number | null = null;
      let minor: string | null = null;
      if (line.product.sale_mode === "quantity") {
        units = Number(line.quantity);
        if (!Number.isSafeInteger(units) || units < 1) {
          setError("Escribe una cantidad entera mayor que cero.");
          return 0;
        }
      } else {
        const value = parseMinorUnits(
          line.amount,
          currencyScale(business.currency, business.locale),
          decimalSeparator,
        );
        if (value === null || value <= ZERO) {
          setError("Escribe un importe válido.");
          return 0;
        }
        minor = value.toString();
      }
      if (paymentTiming === "before_service" && line.lineServiceStatus === "delivered") {
        setError("En este flujo primero se cobra y después se entrega.");
        return 0;
      }
      parsed.push({ ...line, units, minor });
    }
    let saved = 0;
    if (!isOnline) {
      if (!offlineAllowed()) {
        setError("Este celular no tiene una sesión vigente con permiso para registrar productos.");
        return 0;
      }
      const tracking = selectedAccount?.service_tracking_at_open ?? true;
      // Every line is checked before any is queued, so a shortage saves nothing.
      const wanted = new Map<string, number>();
      for (const { product, units } of parsed) {
        const capacity = salesCache?.capacities?.find((entry) => entry.product_id === product.id);
        const total = (wanted.get(product.id) ?? 0) + (units ?? 1);
        wanted.set(product.id, total);
        if (
          product.sale_mode === "quantity" &&
          business.enabled_modules.includes("inventario") &&
          salesCache?.capacities === undefined
        ) {
          setError(
            "Sincroniza este celular para comprobar si el producto tiene control de existencias.",
          );
          return 0;
        }
        if (capacity && capacity.available_quantity < total) {
          setError(
            `Este celular tiene ${capacity.available_quantity} unidades disponibles de ${product.name}.`,
          );
          return 0;
        }
      }
      setWorking(true);
      setError("");
      const failure = await attempt(async () => {
        let nextItems = items;
        let capacities = salesCache?.capacities;
        for (const { product, units, minor, lineServiceStatus } of parsed) {
          const delivered = tracking ? lineServiceStatus === "delivered" : true;
          const capacity = capacities?.find((entry) => entry.product_id === product.id);
          const operationId = await queueSalesOperation("item", {
            localAccountId: accountId,
            productId: product.id,
            quantity: units,
            amount: minor,
            delivered,
            recipeId: capacity?.recipe_id ?? null,
            recipeVersion: capacity?.recipe_version ?? null,
            recipeSnapshotKnown: true,
          });
          if (!operationId) throw new Error("No se pudo guardar el producto en este celular.");
          const lineTotal =
            product.sale_mode === "amount"
              ? BigInt(minor!)
              : BigInt(product.price_minor_units) * BigInt(units!);
          const count = units ?? 1;
          const item: Line = {
            id: operationId,
            product_id: product.id,
            product_name: product.name,
            sale_mode: product.sale_mode,
            quantity: units,
            line_total_minor_units: lineTotal.toString(),
            service_status: delivered ? "delivered" : "pending",
            ready_quantity: 0,
            delivered_quantity: delivered ? count : 0,
            created_device_id: capacity ? device : null,
          };
          nextItems = [...nextItems, item];
          capacities = capacities?.map((entry) =>
            entry.product_id === product.id
              ? {
                  ...entry,
                  available_quantity: entry.available_quantity - count,
                  reserved_quantity: entry.reserved_quantity + (delivered ? 0 : count),
                  quantity_on_hand:
                    entry.quantity_on_hand - (entry.recipe_id ? count : delivered ? count : 0),
                }
              : entry,
          );
          setItems(nextItems);
          const stored = await salesStorage.readSnapshot(business.id);
          await saveSalesCache({
            items: { ...(stored?.items ?? {}), [accountId]: nextItems },
            ...(capacities ? { capacities } : {}),
          });
          saved += 1;
        }
        setNotice(
          parsed.length === 1
            ? "Producto guardado en este celular. Pendiente de sincronizar."
            : "Productos guardados en este celular. Pendientes de sincronizar.",
        );
      });
      if (failure) setError(errorOf(failure.cause));
      setWorking(false);
      return saved;
    }
    setWorking(true);
    const failure = await attempt(async () => {
      setError("");
      for (const { product, units, minor, lineServiceStatus, operationId } of parsed) {
        const { error: addError } = await client.rpc("add_business_account_item", {
          p_operation_id: operationId ?? crypto.randomUUID(),
          p_business_id: business.id,
          p_device_id: device,
          p_actor_id: actorId,
          p_account_id: accountId,
          p_product_id: product.id,
          p_quantity: units,
          p_amount: minor,
          p_delivered: lineServiceStatus === "delivered",
        });
        if (addError) {
          setError(addError.message);
          break;
        }
        saved += 1;
      }
      if (!saved) return;
      const { data, error: itemsError } = await client.rpc("list_business_account_items", {
        p_account_id: accountId,
      });
      if (itemsError) throw itemsError;
      const serverItems = (data as Line[]).map((item) => ({ ...item, serverId: item.id }));
      setItems(serverItems);
      const capResult = await client.rpc("list_business_inventory_sales_capacity", {
        p_business_id: business.id,
        p_device_id: device,
        p_actor_id: actorId,
      });
      if (capResult.error) throw capResult.error;
      const stored = await salesStorage.readSnapshot(business.id);
      await saveSalesCache({
        items: { ...(stored?.items ?? {}), [accountId]: serverItems },
        capacities: capResult.data as SalesCapacity[],
      });
    });
    if (failure) setError(errorOf(failure.cause));
    setWorking(false);
    return saved;
  }

  const addItem = async (line: ItemDraft) => (await addItems([line])) === 1;

  /** Marks lines of the selected account prepared or delivered, one movement per line. */
  async function markServiceMovements(moves: ServiceMove[]) {
    if (
      !requirePedidosEnabled() ||
      !client ||
      !business ||
      !actorId ||
      !selectedAccount ||
      !moves.length
    )
      return;
    const parsed: Array<ServiceMove & { units: number | null }> = [];
    for (const move of moves) {
      if (!selectedAccount.service_tracking_at_open && move.movement === "prepared") {
        setError("Esta cuenta se registró sin seguimiento de preparación.");
        return;
      }
      const units = move.item.sale_mode === "amount" ? null : Number(move.quantity);
      if (move.item.sale_mode === "quantity" && (!Number.isSafeInteger(units) || units! < 1)) {
        setError("Escribe una cantidad entera mayor que cero.");
        return;
      }
      if (
        move.movement === "delivered" &&
        paymentTiming === "before_service" &&
        selectedAccount.status !== "paid"
      ) {
        setError("Cobra la cuenta antes de entregar los productos.");
        return;
      }
      parsed.push({ ...move, units });
    }
    setWorking(true);
    setError("");
    const failure = await attempt(async () => {
      if (!isOnline && (!offlineAllowed() || !localPerson?.permissions["orders.write"]))
        throw new Error(
          "Este celular no tiene una sesión vigente para registrar movimientos de atención.",
        );
      let nextItems = items;
      let capacities = salesCache?.capacities;
      for (const { item, movement, units } of parsed) {
        const count = units ?? 1;
        if (!isOnline) {
          const operationId = await queueSalesOperation(
            movement === "prepared" ? "prepared" : "delivery",
            { localAccountId: accountId, localItemId: item.id, quantity: units },
          );
          if (!operationId) throw new Error("No se pudo guardar el movimiento en este celular.");
          nextItems = nextItems.map((line) => {
            if (line.id !== item.id) return line;
            if (movement === "prepared")
              return { ...line, ready_quantity: (line.ready_quantity ?? 0) + count };
            const delivered = (line.delivered_quantity ?? 0) + count;
            return {
              ...line,
              // Without preparation tracking, units are delivered without ever being ready.
              ready_quantity: Math.max(0, (line.ready_quantity ?? 0) - count),
              delivered_quantity: delivered,
              service_status: delivered >= (line.quantity ?? 1) ? "delivered" : "pending",
            };
          });
          capacities = capacities?.map((entry) =>
            entry.product_id === item.product_id &&
            entry.reserved_quantity >= count &&
            (movement === "delivered" || entry.recipe_id)
              ? {
                  ...entry,
                  reserved_quantity: entry.reserved_quantity - count,
                  quantity_on_hand: entry.recipe_id
                    ? entry.quantity_on_hand
                    : entry.quantity_on_hand - count,
                }
              : entry,
          );
        } else {
          const rpc =
            movement === "prepared"
              ? "mark_business_item_prepared"
              : "mark_business_item_delivered";
          const { data, error: movementError } = await client.rpc(rpc, {
            p_operation_id: crypto.randomUUID(),
            p_business_id: business.id,
            p_device_id: device,
            p_actor_id: actorId,
            p_item_id: item.serverId ?? item.id,
            p_quantity: units,
            p_recorded_at: new Date().toISOString(),
          });
          if (movementError) throw movementError;
          nextItems = nextItems.map((line) =>
            line.id === item.id ? ({ ...data, serverId: (data as Line).id } as Line) : line,
          );
          const capResult = await client.rpc("list_business_inventory_sales_capacity", {
            p_business_id: business.id,
            p_device_id: device,
            p_actor_id: actorId,
          });
          if (capResult.error) throw capResult.error;
          capacities = capResult.data as SalesCapacity[];
        }
        // Saved after every movement, so a later failure keeps what already happened.
        const nextAccounts =
          selectedAccount.status === "paid" &&
          !nextItems.some((line) => line.service_status === "pending")
            ? accounts.filter((account) => account.id !== accountId)
            : accounts;
        setItems(nextItems);
        setAccounts(nextAccounts);
        const stored = await salesStorage.readSnapshot(business.id);
        await saveSalesCache({
          accounts: nextAccounts,
          items: { ...(stored?.items ?? {}), [accountId]: nextItems },
          ...(capacities ? { capacities } : {}),
        });
      }
      if (!isOnline)
        setNotice(
          `${parsed[0]!.movement === "prepared" ? "Preparación" : "Entrega"} guardada en este celular. Pendiente de comunicar.`,
        );
    });
    if (failure) {
      setError(errorOf(failure.cause));
    }
    setWorking(false);
  }

  const markServiceMovement = (item: Line, movement: ServiceMove["movement"], quantity: string) =>
    markServiceMovements([{ item, movement, quantity }]);

  /**
   * Moves lines, whole or by units, from the selected account to another account of its table.
   * The destination is passed as an object so that an account opened a moment ago works too.
   */
  async function moveItems(moves: TransferMove[], destination: Account) {
    if (
      !requirePedidosEnabled() ||
      !client ||
      !business ||
      !actorId ||
      !selectedAccount ||
      selectedAccount.status === "paid" ||
      !moves.length
    )
      return false;
    if (
      destination.id === selectedAccount.id ||
      destination.status === "paid" ||
      destination.table_id !== selectedAccount.table_id ||
      !selectedAccount.table_id
    ) {
      setError("Elige otra cuenta abierta de la misma mesa.");
      return false;
    }
    let parsed: Array<TransferMove & { allocation: ReturnType<typeof allocateTransfer> }> = [];
    const allocationFailure = await attempt(async () => {
      parsed = moves.map((move) => ({
        ...move,
        allocation: allocateTransfer(
          move.item.sale_mode,
          move.item.quantity,
          BigInt(move.item.line_total_minor_units),
          move.quantity,
        ),
      }));
    });
    if (allocationFailure) {
      setError(errorOf(allocationFailure.cause));
      return false;
    }
    if (!isOnline && !offlineAllowed()) {
      setError("Este celular no tiene una sesión vigente para separar productos.");
      return false;
    }
    let done = false;
    setWorking(true);
    // Opening the destination a moment ago selected it; the move belongs to the source account.
    setAccountId(selectedAccount.id);
    const failure = await attempt(async () => {
      setError("");
      if (isOnline) {
        const destinationServerId = destination.serverId ?? destination.id;
        let moveError = "";
        for (const { item, quantity } of parsed) {
          const { error: rpcError } = await client.rpc("move_business_account_item", {
            p_operation_id: crypto.randomUUID(),
            p_business_id: business.id,
            p_device_id: device,
            p_actor_id: actorId,
            p_source_item_id: item.serverId ?? item.id,
            p_destination_account_id: destinationServerId,
            p_quantity: quantity,
          });
          if (rpcError) {
            moveError = rpcError.message;
            break;
          }
        }
        await reload(business.id, device, actorId);
        const stored = await salesStorage.readSnapshot(business.id);
        setItems(stored?.items[selectedAccount.id] ?? []);
        if (moveError) throw new Error(moveError);
      } else {
        const stored = await salesStorage.readSnapshot(business.id);
        let local: TransferState = {
          remaining: items,
          received: stored?.items[destination.id] ?? [],
          transfers: stored?.transfers ?? [],
        };
        for (const move of parsed) {
          const operationId = await queueSalesOperation("move_item", {
            localAccountId: selectedAccount.id,
            sourceLocalAccountId: selectedAccount.id,
            destinationLocalAccountId: destination.id,
            localItemId: move.item.id,
            quantity: move.quantity,
          });
          if (!operationId) throw new Error("No se pudo guardar el traslado en este celular.");
          local = applyTransfer(local, move, selectedAccount, destination, operationId);
          setItems(local.remaining);
          const latest = await salesStorage.readSnapshot(business.id);
          await saveSalesCache({
            items: {
              ...latest?.items,
              [selectedAccount.id]: local.remaining,
              [destination.id]: local.received,
            },
            transfers: local.transfers,
          });
        }
      }
      const amount = parsed.reduce((sum, move) => sum + move.allocation.movedAmount, ZERO);
      setNotice(
        `${formatMinorUnits(amount, business.currency, business.locale)} trasladados de ${selectedAccount.name} a ${destination.name}.`,
      );
      done = true;
    });
    if (failure) setError(errorOf(failure.cause));
    setWorking(false);
    return done;
  }

  async function moveItem(item: Line, destinationId: string, quantity: string) {
    const destination = accounts.find(
      (account) => account.id === destinationId || account.serverId === destinationId,
    );
    if (!destination) {
      setError("Elige otra cuenta abierta de la misma mesa.");
      return;
    }
    let units: number | null = null;
    if (item.sale_mode === "quantity") {
      units = Number(quantity);
      if (!Number.isSafeInteger(units) || units < 1) {
        setError("Indica una cantidad entera mayor que cero.");
        return;
      }
    }
    const done = await moveItems([{ item, quantity: units }], destination);
    if (done) selectSalesAccount(destination.id);
    // The lines of the destination are read after the move, not from this render.
    if (done && business) {
      const stored = await salesStorage.readSnapshot(business.id);
      setItems(stored?.items[destination.id] ?? []);
    }
    return done;
  }

  const reviewQueues: ReviewQueues = {
    unverifiedReviews,
    unverifiedReviewHistory,
    timeReviews,
    timeReviewHistory,
    pendingCashReviews,
    cashReviewHistory,
    refundReviews,
    refundReviewHistory,
  };

  function showTimeReviews(queue: TimeReview[], history: TimeReviewHistory[]) {
    setTimeReviews(queue);
    setTimeReviewHistory(history);
  }

  function showRefundReviews(queue: RefundReview[], history: RefundReviewHistory[]) {
    setRefundReviews(queue);
    setRefundReviewHistory(history);
  }

  function toggleParticipant(deviceId: string, participates: boolean) {
    setParticipatingDeviceIds((current) =>
      participates ? [...current, deviceId] : current.filter((id) => id !== deviceId),
    );
  }

  function chooseTable(tableId: string) {
    setSelectedTableId(tableId);
  }

  async function perform(task: () => Promise<void>) {
    setWorking(true);
    const failure = await attempt(task);
    if (failure) setError(errorOf(failure.cause));
    setWorking(false);
  }

  /** Feedback and sync actions every section shares, once a local person may operate. */
  const ctx: SalesContext | null =
    client && business && authorization && actorId
      ? {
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
          fail: setError,
          confirm: setNotice,
          refresh: () => reload(business.id, device, actorId),
          requirePedidosEnabled,
          offlineAllowed,
          countQueuedOperation: () => setPendingSalesCount((count) => count + 1),
          recountPendingSales: async () =>
            setPendingSalesCount((await salesStorage.pending(business.id)).length),
          markReviewQueueChanged: () => setReviewQueueRevision((current) => current + 1),
        }
      : null;

  function continueFromReceipt() {
    if (!receipt) return;
    linkedFrom.current = receiptAccountId;
    setSelectedTableId(receipt.account.table_id ?? "");
    setAccountNameRequest({ name: `${receipt.account.name} · continuación` });
    setNotice("Escribe y abre la nueva cuenta vinculada al consumo anterior.");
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

  async function pay(received: string, via?: PaymentVia) {
    let done = false;
    if (!requirePedidosEnabled() || !client || !business || !actorId || !accountId) return;
    if (
      paymentTiming === "after_service" &&
      items.some((item) => item.service_status === "pending")
    ) {
      setError("Entrega todos los productos antes de cobrar.");
      return;
    }
    if (via && !isOnline) {
      setError("Sin conexión solo se puede cobrar en efectivo.");
      return;
    }
    const receivedMinor =
      cashEntryMode === "exact" || via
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
        done = true;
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
      const charge = {
        p_operation_id: crypto.randomUUID(),
        p_business_id: business.id,
        p_device_id: device,
        p_actor_id: actorId,
        p_account_id: accountId,
        p_recorded_at: recordedAt,
      };
      const { data: paymentData, error: payError } = via
        ? await client.rpc("pay_business_account_by_method", {
            ...charge,
            p_method: via.method,
            p_reference: via.reference,
          })
        : await client.rpc("pay_business_account", {
            ...charge,
            p_received: receivedMinor.toString(),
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
          done = true;
          await saveSalesCache({
            accounts: nextAccounts,
            paidAccounts: nextPaid,
            paymentIds: { ...(salesCache?.paymentIds ?? {}), [accountId]: paymentData.id },
            receipts: { ...(salesCache?.receipts ?? {}), [accountId]: parsedReceipt },
          });
          await reload(business.id, device, actorId);
          setNotice(`Cobro registrado en ${methodLabel(via?.method ?? "efectivo").toLowerCase()}.`);
        }
      }
    });
    if (failure) setError(errorOf(failure.cause));
    setWorking(false);
    return done;
  }

  return {
    accountHasOtherDeviceControlledSales,
    accountId,
    accountNameRequest,
    accountPaymentConflicts,
    accounts,
    activeSalesLink,
    actorId,
    addItem,
    addItems,
    attendTableAccount,
    authorization,
    business,
    cancelEmptyAccount,
    cash,
    cashEntryMode,
    cashSummary,
    chooseTable,
    continueFromReceipt,
    createAccount,
    createTable,
    ctx,
    device,
    error,
    exactPaymentInput,
    isOnline,
    items,
    loadReceipt,
    localPerson,
    markServiceMovement,
    markServiceMovements,
    moveItem,
    moveItems,
    notice,
    openCash,
    paidAccounts,
    participantDevices,
    participatingDeviceIds,
    pay,
    payment,
    paymentTiming,
    pedidosEnabled,
    pendingSalesCount,
    products,
    receipt,
    receiptAccountId,
    receiptRefundReview,
    refundReviews,
    releaseTable,
    reload,
    renameAccount,
    reviewQueues,
    salesCache,
    selectSalesAccount,
    selectedAccount,
    selectedTableId,
    session,
    showRefundReviews,
    showTimeReviews,
    startTableAccount,
    syncSales,
    tables,
    toggleParticipant,
    totalLabel,
  };
}
