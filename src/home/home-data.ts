import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/backend/database.types";
import { createBackendClient, getSessionOrCreateAnonymous } from "@/backend/client";
import { availableBusinessLinks } from "@/business/business-navigation-links";
import { getLocalActiveUser, readLocalAuthorizations } from "@/devices/local-auth";
import { expenseStorage } from "@/expenses/storage";
import { inventoryStorage } from "@/inventory/storage";
import type { CashSummary } from "@/sales/sales-types";
import { salesStorage } from "@/sales/storage";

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
      const session = await getSessionOrCreateAnonymous(client);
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
  const reviewAllowed = sales && permissions?.["operations.review"];
  const notesAllowed = has("notas");
  const [
    cash,
    accounts,
    tables,
    stock,
    expenses,
    notes,
    recipes,
    reviews,
    salesCache,
    inventoryCache,
    pending,
  ] = await Promise.all([
    connected && sales ? rows(connected.rpc("get_open_business_cash", args)) : undefined,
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
            .limit(3),
        )
      : undefined,
    connected && expensesAllowed
      ? rows(
          connected
            .rpc("list_business_expenses", args)
            .order("recorded_at", { ascending: false })
            .limit(1),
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
        ])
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
  return {
    business,
    permissions,
    links,
    hasSession,
    operatorReady: !!actor,
    operator: actor?.email ?? sessionEmail,
    device: authorization?.name ?? null,
    failed:
      failed ||
      [
        cash,
        accounts,
        tables,
        stock,
        expenses,
        notes,
        recipes,
        salesCache,
        inventoryCache,
        ...(reviews ?? []),
        ...(pending ?? []),
      ].includes(null),
    cashStatus,
    openedAt: cash?.[0]?.opened_at,
    cashSummary,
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
    cachedItems: salesCache?.items,
    tables: tables ?? (tablesAllowed ? salesCache?.tables : undefined) ?? null,
    stock: stock ?? inventoryCache?.items.filter(({ active }) => active).slice(0, 3) ?? null,
    expenses: expenses ?? null,
    notes: notes ?? null,
    recipes: recipes ?? null,
    reviewCount: reviews?.reduce((count, result) => count + (result?.length ?? 0), 0) ?? 0,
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
