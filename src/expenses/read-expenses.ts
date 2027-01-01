import type { Session } from "@supabase/supabase-js";
import { createBackendClient, getSession } from "@/backend/client";
import {
  getLocalActiveUser,
  readLocalAuthorizations,
  localDeviceId,
} from "@/devices/local-authorization";
import type { LocalDeviceAuthorization } from "@/devices/local-authorization";
import type {
  ExpenseBusiness,
  ExpenseInventoryLink,
  InventoryMovementOption,
  SyncedExpense,
} from "./expense-views";
import { expenseStorage, type ExpenseDraft } from "./storage";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const client = url && key ? createBackendClient(url, key) : null;

export type LoadedExpenses = {
  session: Session | null;
  business: ExpenseBusiness | null;
  authorization: LocalDeviceAuthorization | null;
  actorId: string | null;
  rows: SyncedExpense[];
  drafts: ExpenseDraft[];
  inventoryMovements: InventoryMovementOption[];
  inventoryLinks: ExpenseInventoryLink[];
  inventoryPermission: boolean;
  cashRegisterId: string | null;
  cashExpectedMinor: bigint | null;
};

export const noExpenses: LoadedExpenses = {
  session: null,
  business: null,
  authorization: null,
  actorId: null,
  rows: [],
  drafts: [],
  inventoryMovements: [],
  inventoryLinks: [],
  inventoryPermission: false,
  cashRegisterId: null,
  cashExpectedMinor: null,
};

async function readCashSummary(businessId: string, currentDeviceId: string, actorId: string) {
  const summary = await client!.rpc("get_business_cash_summary", {
    p_business_id: businessId,
    p_device_id: currentDeviceId,
    p_actor_id: actorId,
  });
  if (summary.error) throw summary.error;
  const payload = summary.data as {
    register?: { id: string };
    expected_amount_minor_units?: string;
  } | null;
  const registerId = payload?.register?.id ?? null;
  if (registerId) localStorage.setItem(`nomos-expense-cash-register:${businessId}`, registerId);
  else localStorage.removeItem(`nomos-expense-cash-register:${businessId}`);
  const expected =
    payload?.expected_amount_minor_units !== undefined &&
    payload.expected_amount_minor_units !== null
      ? BigInt(payload.expected_amount_minor_units)
      : null;
  return { cashRegisterId: registerId, cashExpectedMinor: expected };
}

async function readInventoryLinks(businessId: string) {
  const [movements, links] = await Promise.all([
    client!.rpc("list_business_inventory_movements", { p_business_id: businessId }),
    client!.rpc("list_business_expense_inventory_links", { p_business_id: businessId }),
  ]);
  if (movements.error) throw movements.error;
  if (links.error) throw links.error;
  return {
    inventoryMovements: movements.data as InventoryMovementOption[],
    inventoryLinks: links.data as ExpenseInventoryLink[],
  };
}

function readOffline(session: Session, localAuthorizations: LocalDeviceAuthorization[]) {
  const local = localAuthorizations.find(
    (item) =>
      item.authorizedUsers.some((person) => person.id === session.user.id) &&
      item.status === "authorized",
  );
  if (!local) return Promise.resolve({ session });
  return expenseStorage.list(local.businessId).then((drafts) => ({
    session,
    authorization: local,
    actorId: getLocalActiveUser(local.businessId),
    business: local.snapshot.business as ExpenseBusiness,
    cashRegisterId: localStorage.getItem(`nomos-expense-cash-register:${local.businessId}`),
    cashExpectedMinor: null,
    drafts,
  }));
}

// `apply` publishes the profile early so a later RPC failure still shows the business.
export async function readExpenses(
  apply: (patch: Partial<LoadedExpenses>) => void,
): Promise<Partial<LoadedExpenses>> {
  if (!client) return {};
  const session = await getSession(client);
  if (!session) return { session };
  const localAuthorizations = await readLocalAuthorizations();
  if (!navigator.onLine) return readOffline(session, localAuthorizations);
  const membership = await client
    .from("business_members")
    .select("business_id,permissions")
    .eq("user_id", session.user.id)
    .limit(1)
    .single();
  if (membership.error) throw membership.error;
  const person = membership.data.permissions as Record<string, boolean>;
  const businessId = membership.data.business_id;
  const actorId = getLocalActiveUser(businessId);
  const authorization =
    localAuthorizations.find(
      (item) => item.businessId === businessId && item.deviceId === localDeviceId(),
    ) ?? null;
  const profile = await client
    .from("test_businesses")
    .select("id,name,currency,locale,time_zone,accent,enabled_modules")
    .eq("id", businessId)
    .single();
  if (profile.error) throw profile.error;
  const business = profile.data as ExpenseBusiness;
  apply({
    session,
    actorId,
    authorization,
    business,
    drafts: await expenseStorage.list(business.id),
  });
  const modules = business.enabled_modules;
  const canWrite = Boolean(person["expenses.write"] && modules.includes("gastos"));
  const canLink = Boolean(canWrite && person["inventory.write"] && modules.includes("inventario"));
  const rows = canWrite
    ? await client.rpc("list_business_expenses", { p_business_id: business.id })
    : { data: [], error: null };
  if (rows.error) throw rows.error;
  const cash =
    authorization && person["cash.collect"] && actorId
      ? await readCashSummary(business.id, authorization.deviceId, actorId)
      : { cashRegisterId: null, cashExpectedMinor: null };
  return {
    ...cash,
    rows: rows.data as SyncedExpense[],
    inventoryPermission: canLink,
    ...(canLink
      ? await readInventoryLinks(business.id)
      : { inventoryMovements: [], inventoryLinks: [] }),
  };
}

export async function uploadDraft(draft: ExpenseDraft) {
  const receipt =
    draft.receipt instanceof Blob
      ? draft.receipt
      : draft.receipt
        ? new Blob([draft.receipt.data], { type: draft.receipt.type })
        : null;
  const path = receipt ? `${draft.businessId}/${draft.operationId}` : null;
  if (receipt) {
    const upload = await client!.storage
      .from("business-files")
      .upload(path!, receipt, { upsert: true });
    if (upload.error) throw upload.error;
  }
  const result = await client!.rpc("create_business_expense", {
    p_operation_id: draft.operationId,
    p_business_id: draft.businessId,
    p_device_id: draft.deviceId,
    p_actor_id: draft.actorId,
    p_amount: draft.amount,
    p_description: draft.description,
    p_receipt_path: path,
    p_recorded_at: draft.recordedAt,
    p_register_id: draft.cashRegisterId,
    p_cash_operation_id: draft.cashOperationId,
  });
  if (result.error) throw result.error;
  await expenseStorage.put({ ...draft, receipt: null, status: "sent" });
}
