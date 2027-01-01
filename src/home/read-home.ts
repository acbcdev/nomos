import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/backend/database-types";
import { createBackendClient, getSession } from "@/backend/client";
import { availableBusinessLinks } from "@/business/business-navigation-links";
import type { Product } from "@/business/business-types";
import { getLocalActiveUser, readLocalAuthorizations } from "@/devices/local-authorization";
import { expenseStorage } from "@/expenses/storage";
import { inventoryStorage } from "@/inventory/storage";
import type { ScheduledOrder } from "@/scheduled-orders/order-model";
import type { DirectTicket } from "./home-direct-sales";
import type { PendingCashMovement } from "@/sales/cash-breakdown";
import type {
  AccountPaymentConflict,
  CashSummary,
  PendingCashReview,
  RefundReview,
  TimeReview,
  UnverifiedOperationReview,
} from "@/sales/sales-model";
import { salesStorage } from "@/sales/storage";
import { cashOnly, chargeAccount, readPaymentSettings } from "@/sales/payment-methods";
import {
  buildHomeReviewCases,
  resolveHomeReviewCase,
  type HomeReviewCase,
} from "./home-review-cases";
import type { DirectSaleCollect } from "./home-direct-sale";

type Row<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Row"];
type Client = SupabaseClient<Database>;
export type HomeBusiness = Pick<
  Row<"test_businesses">,
  "id" | "name" | "locale" | "time_zone" | "enabled_modules"
> & { currency?: string; accent?: string };
export type HomeAccount = Pick<
  Row<"business_accounts">,
  "id" | "name" | "created_at" | "service_mode"
> & { table_id?: string | null };
export type HomeItem = Pick<
  Row<"business_account_items">,
  "product_name" | "quantity" | "line_total_minor_units"
>;
export type HomeProduct = Product;

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const backend = url && key ? createBackendClient(url, key) : null;
const profiles = "id,name,locale,time_zone,enabled_modules,currency,accent";

export function homeDeviceId() {
  const storageKey = "nomos-sync-device-id";
  const existing = localStorage.getItem(storageKey);
  if (existing) return existing;
  const id =
    typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `nomos-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  localStorage.setItem(storageKey, id);
  return id;
}

async function rows<T>(query: PromiseLike<{ data: T | null; error: unknown }>) {
  try {
    const { data, error } = await query;
    return error ? null : data;
  } catch {
    return null;
  }
}

export async function readHomeAccount(client: Client, accountId: string) {
  return rows(client.rpc("list_business_account_items", { p_account_id: accountId }));
}

export async function readHome(deviceId: string, online: boolean, client = backend) {
  const authorizations = await readLocalAuthorizations().catch(() => null);
  let failed = authorizations === null;
  let authorization = authorizations?.find((entry) => entry.deviceId === deviceId) ?? null;
  let business: HomeBusiness | null = null;
  let permissions: Record<string, boolean> | null = null;
  let sessionEmail: string | null = null;
  let hasSession = false;

  if (client && online) {
    try {
      const session = await getSession(client);
      hasSession = !!session;
      sessionEmail = session?.user.email ?? null;
      if (session) {
        const membership = await client
          .from("business_members")
          .select("business_id,permissions")
          .eq("user_id", session.user.id)
          .limit(1)
          .maybeSingle();
        if (membership.error) throw membership.error;
        if (membership.data) {
          const { business_id: businessId } = membership.data;
          authorization =
            authorizations?.find(
              (entry) => entry.deviceId === deviceId && entry.businessId === businessId,
            ) ?? null;
          const profile = await client
            .from("test_businesses")
            .select(profiles)
            .eq("id", businessId)
            .single();
          if (profile.error) throw profile.error;
          business = profile.data;
          permissions = membership.data.permissions as Record<string, boolean>;
        }
      }
    } catch {
      failed = true;
    }
  }

  const connected = business ? client : null;
  business ??= (authorization?.snapshot.business as HomeBusiness | undefined) ?? null;
  const activeId = authorization ? getLocalActiveUser(authorization.businessId) : null;
  const active =
    authorization &&
    authorization.status !== "lost" &&
    authorization.status !== "revoked" &&
    authorization.expiresAt > Date.now();
  const actor = active
    ? authorization?.authorizedUsers.find(({ id }) => id === activeId)
    : undefined;
  permissions = actor?.permissions ?? permissions;
  const links = business ? availableBusinessLinks(business.enabled_modules, permissions) : [];
  const has = (module: (typeof links)[number]["key"]) => links.some(({ key }) => key === module);
  const args = { p_business_id: business?.id ?? "" };
  const sales = !!actor && has("pedidos");
  const accountsAllowed =
    sales && !!(permissions?.["orders.write"] || permissions?.["cash.collect"]);
  const tablesAllowed = !!actor && has("mesas");
  const stockAllowed = has("inventario");
  const expensesAllowed = has("gastos");
  const reviewAllowed = sales && Boolean(permissions?.["operations.review"]);
  const cashReviewOnly = sales && !reviewAllowed && Boolean(permissions?.["cash.open"]);
  const notesAllowed = has("notas");
  // Someone who can set the business up sees «Para empezar» until the first charge.
  const canStart = Boolean(
    connected && has("pedidos") && permissions?.["catalog.manage"] && permissions?.["cash.open"],
  );
  const paid =
    connected && canStart ? await rows(connected.rpc("list_business_paid_accounts", args)) : null;
  const firstUse = paid?.length === 0;
  const directSales =
    connected && sales ? await rows(connected.rpc("list_business_direct_sales", args)) : null;
  const orders =
    connected && has("encargos")
      ? await rows(connected.rpc("list_business_scheduled_orders", args))
      : undefined;
  const [
    cash,
    accounts,
    tables,
    stock,
    expenses,
    notes,
    recipes,
    reviews,
    cashOnlyReviews,
    salesCache,
    inventoryCache,
    pending,
    products,
  ] = await Promise.all([
    connected && (sales || firstUse)
      ? rows(connected.rpc("get_open_business_cash", args))
      : undefined,
    connected && accountsAllowed
      ? rows(connected.rpc("list_business_accounts", args).eq("status", "open"))
      : undefined,
    connected && tablesAllowed ? rows(connected.rpc("list_business_tables", args)) : undefined,
    connected && stockAllowed
      ? rows(
          connected
            .rpc("list_business_inventory_items", args)
            .eq("active", true)
            .order("name")
            .limit(50),
        )
      : undefined,
    connected && expensesAllowed
      ? rows(
          connected
            .rpc("list_business_expenses", args)
            .order("recorded_at", { ascending: false })
            .limit(20),
        )
      : undefined,
    connected && notesAllowed
      ? rows(
          connected
            .rpc("list_business_notes", args)
            .order("created_at", { ascending: false })
            .limit(1),
        )
      : undefined,
    connected && notesAllowed
      ? rows(
          connected
            .rpc("list_business_recipes", args)
            .order("created_at", { ascending: false })
            .limit(1),
        )
      : undefined,
    connected && reviewAllowed
      ? Promise.all([
          rows(connected.rpc("list_business_time_review_queue", args)),
          rows(connected.rpc("list_business_refund_review_queue", args)),
          rows(connected.rpc("list_business_unverified_operations", args)),
          rows(connected.rpc("list_business_pending_cash_reviews", args)),
          rows(connected.rpc("list_business_account_payment_conflicts", args)),
        ])
      : undefined,
    connected && cashReviewOnly
      ? rows(connected.rpc("list_business_pending_cash_reviews", args))
      : undefined,
    !connected && (accountsAllowed || tablesAllowed)
      ? salesStorage.readSnapshot(args.p_business_id).catch(() => null)
      : undefined,
    !connected && actor && stockAllowed
      ? inventoryStorage.read(args.p_business_id).catch(() => null)
      : undefined,
    actor
      ? Promise.all([
          has("pedidos") ? salesStorage.pending(args.p_business_id).catch(() => null) : undefined,
          expensesAllowed
            ? expenseStorage.pending(args.p_business_id).catch(() => null)
            : undefined,
          stockAllowed ? inventoryStorage.pending(args.p_business_id).catch(() => null) : undefined,
        ])
      : undefined,
    connected && (accountsAllowed || firstUse)
      ? rows(
          connected
            .from("business_products")
            .select("id,name,price_minor_units,sale_mode,active")
            .eq("business_id", args.p_business_id)
            .eq("active", true)
            .order("name"),
        )
      : undefined,
  ]);

  const cashStatus = cash ? (cash.length ? "open" : "closed") : "unknown";
  let cashSummary: CashSummary | null = null;
  if (
    connected &&
    cash?.[0] &&
    actor &&
    (permissions?.["cash.open"] || permissions?.["cash.collect"])
  ) {
    try {
      const summary = await connected.rpc("get_business_cash_summary", {
        p_business_id: business!.id,
        p_device_id: deviceId,
        p_actor_id: actor.id,
      });
      if (!summary.error && summary.data) cashSummary = summary.data as unknown as CashSummary;
    } catch {
      cashSummary = null;
    }
  }
  const reviewCases: HomeReviewCase[] = business
    ? buildHomeReviewCases(
        {
          times: reviews?.[0] as TimeReview[] | null | undefined,
          refunds: reviews?.[1] as RefundReview[] | null | undefined,
          unverified: reviews?.[2] as UnverifiedOperationReview[] | null | undefined,
          closes: (reviews?.[3] ?? cashOnlyReviews) as PendingCashReview[] | null | undefined,
          payments: reviews?.[4] as AccountPaymentConflict[] | null | undefined,
        },
        business,
      )
    : [];
  const pendingCashMovements: PendingCashMovement[] = (pending?.[0] ?? [])
    .filter((item) => item.kind === "cash_movement")
    .map((item) => ({
      id: item.operationId,
      direction: item.payload.direction === "in" ? "in" : "out",
      amount_minor_units: String(item.payload.amount ?? "0"),
      reason: String(item.payload.reason ?? "Movimiento"),
      created_at: item.createdAt,
    }));
  return {
    business,
    firstUse: firstUse && connected ? { client: connected, actorId: actor?.id ?? null } : null,
    permissions,
    links,
    hasSession,
    operatorReady: !!actor,
    operator: actor?.email ?? sessionEmail,
    device: authorization?.name ?? null,
    failed:
      failed ||
      [
        orders,
        cash,
        accounts,
        tables,
        stock,
        expenses,
        notes,
        recipes,
        cashOnlyReviews,
        salesCache,
        inventoryCache,
        ...(reviews ?? []),
        ...(pending ?? []),
      ].includes(null),
    cashStatus,
    openedAt: cash?.[0]?.opened_at,
    cashSummary,
    pendingCashMovements,
    accountsAllowed,
    cached: !connected,
    accounts:
      accounts?.filter(({ status }) => status === "open") ??
      (accountsAllowed
        ? salesCache?.accounts.filter(({ status }) => !status || status === "open")
        : undefined) ??
      null,
    readAccount:
      connected && accountsAllowed ? (id: string) => readHomeAccount(connected, id) : null,
    resolveReview:
      connected && business
        ? (
            reviewCase: HomeReviewCase,
            choiceId: string,
            values: Record<string, string>,
            reason: string,
          ) =>
            resolveHomeReviewCase({
              client: connected,
              businessId: business.id,
              deviceId,
              actorId: actor?.id ?? null,
              reviewCase,
              choiceId,
              values,
              reason,
            })
        : null,
    recordCashMovement:
      business && actor && cash?.[0]
        ? async ({
            direction,
            amountMinor,
            reason,
          }: {
            direction: "in" | "out";
            amountMinor: string;
            reason: string;
          }) => {
            const recordedAt = new Date().toISOString();
            if (!connected || !navigator.onLine) {
              await salesStorage.enqueue({
                operationId: crypto.randomUUID(),
                businessId: business.id,
                deviceId,
                authorizationId: authorization?.authorizationId,
                actorId: actor.id,
                kind: "cash_movement",
                payload: {
                  registerId: cash[0].id,
                  direction,
                  amount: amountMinor,
                  reason,
                },
                createdAt: recordedAt,
                status: "pending",
              });
              return {
                ok: true,
                message:
                  "Movimiento guardado en este dispositivo; el total queda parcial hasta sincronizar.",
              };
            }
            const { error } = await connected.rpc("create_business_cash_movement", {
              p_operation_id: crypto.randomUUID(),
              p_business_id: business.id,
              p_register_id: cash[0].id,
              p_device_id: deviceId,
              p_actor_id: actor.id,
              p_direction: direction,
              p_amount: amountMinor,
              p_reason: reason,
              p_recorded_at: recordedAt,
            });
            return error
              ? { ok: false, message: error.message }
              : { ok: true, message: "Movimiento de caja registrado." };
          }
        : null,
    closeCash:
      connected && business && actor && cash?.[0]
        ? async ({
            countedMinor,
            lostDeviceReason,
          }: {
            countedMinor: string;
            lostDeviceReason: string | null;
          }) => {
            const { error } = await connected.rpc("close_business_cash", {
              p_operation_id: crypto.randomUUID(),
              p_business_id: business.id,
              p_device_id: deviceId,
              p_actor_id: actor.id,
              p_counted_amount: countedMinor,
              p_lost_device_reason: lostDeviceReason,
            });
            return error
              ? { ok: false, message: error.message }
              : { ok: true, message: "Caja cerrada." };
          }
        : null,
    collectDirectSale:
      connected && business && actor && cash?.[0]
        ? async ({ items, receivedMinor, method, reference }: Parameters<DirectSaleCollect>[0]) => {
            const { data: opened, error: openError } = await connected.rpc(
              "create_business_account",
              {
                p_operation_id: crypto.randomUUID(),
                p_business_id: business.id,
                p_device_id: deviceId,
                p_actor_id: actor.id,
                p_name: "Venta directa",
                p_service_mode: "counter",
                p_linked_from: null,
                p_table_id: null,
              },
            );
            if (openError || !opened) {
              return { ok: false, message: openError?.message ?? "No se pudo abrir la venta." };
            }
            let addedItems = 0;
            for (const item of items) {
              const { error: itemError } = await connected.rpc("add_business_account_item", {
                p_operation_id: crypto.randomUUID(),
                p_business_id: business.id,
                p_device_id: deviceId,
                p_actor_id: actor.id,
                p_account_id: opened.id,
                p_product_id: item.productId,
                p_quantity: item.quantity ?? null,
                p_amount: item.amountMinor ?? null,
                p_delivered: false,
              });
              if (itemError) {
                if (addedItems === 0) {
                  await connected.rpc("cancel_empty_business_account", {
                    p_operation_id: crypto.randomUUID(),
                    p_business_id: business.id,
                    p_device_id: deviceId,
                    p_actor_id: actor.id,
                    p_account_id: opened.id,
                    p_reason: "Error al agregar productos en venta directa",
                  });
                }
                return { ok: false, message: itemError.message };
              }
              addedItems += 1;
            }
            const charge = {
              p_operation_id: crypto.randomUUID(),
              p_business_id: business.id,
              p_device_id: deviceId,
              p_actor_id: actor.id,
              p_account_id: opened.id,
              p_recorded_at: new Date().toISOString(),
            };
            const { error: payError } = await chargeAccount(
              connected,
              charge,
              receivedMinor,
              method && { method, reference: reference ?? "" },
            );
            return payError
              ? { ok: false, message: payError.message }
              : { ok: true, message: "Venta directa cobrada." };
          }
        : null,
    directSales: (directSales as DirectTicket[] | null) ?? null,
    orders: (orders as unknown as ScheduledOrder[] | null | undefined) ?? null,
    payment:
      connected && business && (accountsAllowed || firstUse)
        ? await readPaymentSettings(connected, business.id)
        : cashOnly,
    products: (products as HomeProduct[] | null | undefined) ?? [],
    cachedItems: salesCache?.items,
    tables: tables ?? (tablesAllowed ? salesCache?.tables : undefined) ?? null,
    stock: stock ?? inventoryCache?.items.filter(({ active }) => active) ?? null,
    expenses: expenses ?? null,
    notes: notes ?? null,
    recipes: recipes ?? null,
    reviewCases,
    reviewCount: reviewCases.length,
    pending: pending
      ? {
          pedidos: pending[0]?.length ?? 0,
          gastos: pending[1]?.length ?? 0,
          inventario: pending[2]?.length ?? 0,
        }
      : { pedidos: 0, gastos: 0, inventario: 0 },
  };
}

export type HomeData = Awaited<ReturnType<typeof readHome>>;

export function time(value: string, business: HomeBusiness) {
  return new Intl.DateTimeFormat(business.locale, {
    timeStyle: "short",
    timeZone: business.time_zone,
  }).format(new Date(value));
}

export function cashLabel(status: HomeData["cashStatus"]) {
  if (status === "open") return "Caja abierta";
  if (status === "closed") return "Caja cerrada";
  return "Caja sin confirmar";
}
