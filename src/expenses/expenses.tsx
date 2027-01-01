import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { createBackendClient, getSessionOrCreateAnonymous } from "@/backend/client";
import { BusinessFrame } from "@/business/business-frame";
import { ModuleAccessNotice } from "@/business/module-access";
import { Lede, PageHead } from "@/business/page";
import { getLocalActiveUser, readLocalAuthorizations } from "@/devices/local-authorization";
import type { LocalDeviceAuthorization } from "@/devices/local-authorization";
import { attempt } from "@/lib/utils";
import { useOnline } from "@/lib/use-online";
import {
  buildExpenseEntries,
  type ExpenseBusiness,
  type ExpenseInventoryLink,
  type InventoryMovementOption,
  type SyncedExpense,
} from "./expense-views";
import {
  ExpenseDetail,
  ExpenseForm,
  ExpensesHistory,
  ExpensesStrip,
  InventoryLinker,
  type RunExpenseAction,
} from "./expenses-panel";
import { expenseStorage, type ExpenseDraft } from "./storage";
import "../business/business.css";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const client = url && key ? createBackendClient(url, key) : null;

function deviceId() {
  let id = localStorage.getItem("nomos-sync-device-id");
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem("nomos-sync-device-id", id);
  }
  return id;
}

function errorText(error: unknown) {
  return error instanceof Error
    ? error.message
    : error && typeof error === "object" && "message" in error && typeof error.message === "string"
      ? error.message
      : "No se pudo completar la operación.";
}

type Loaded = {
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

const emptyLoaded: Loaded = {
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
async function readExpenses(apply: (patch: Partial<Loaded>) => void): Promise<Partial<Loaded>> {
  if (!client) return {};
  const session = await getSessionOrCreateAnonymous(client);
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
      (item) => item.businessId === businessId && item.deviceId === deviceId(),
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

async function uploadDraft(draft: ExpenseDraft) {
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

function access(loaded: Loaded) {
  const { session, business, authorization, actorId } = loaded;
  const activePerson = authorization?.authorizedUsers.find((item) => item.id === actorId);
  const person = activePerson?.permissions;
  if (!session)
    return {
      person,
      message: (
        <ModuleAccessNotice
          cause={{
            kind: "no-session",
            detail: "Inicia sesión en Configuración para consultar los gastos.",
          }}
        />
      ),
    };
  if (!business?.enabled_modules.includes("gastos"))
    return {
      person,
      message: <ModuleAccessNotice cause={{ kind: "module-disabled", moduleName: "Gastos" }} />,
    };
  if (!actorId || !authorization)
    return {
      person,
      message: (
        <ModuleAccessNotice
          cause={{
            kind: "no-device",
            detail:
              "Prepara este celular y entra con tu PIN en Configuración → Dispositivos para registrar gastos.",
          }}
        />
      ),
    };
  if (!person?.["expenses.write"])
    return {
      person,
      message: (
        <ModuleAccessNotice
          cause={{
            kind: "no-permission",
            moduleName: "Gastos",
            permissionLabel: "Operar Gastos",
            operator: activePerson?.email,
            device: authorization.name,
            canSwitchPerson: authorization.authorizedUsers.length > 1,
          }}
        />
      ),
    };
  return { person, ready: { business, authorization, actorId } };
}

export function Expenses() {
  const [loaded, setLoaded] = useState(emptyLoaded);
  const { business, rows, drafts, cashRegisterId, cashExpectedMinor } = loaded;
  const setDrafts = (next: ExpenseDraft[]) =>
    setLoaded((current) => ({ ...current, drafts: next }));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const online = useOnline();

  async function load() {
    const apply = (patch: Partial<Loaded>) => setLoaded((current) => ({ ...current, ...patch }));
    apply(await readExpenses(apply));
  }
  useEffect(() => {
    void load().catch((cause) => setError(errorText(cause)));
  }, []);

  async function syncDraft(draft: ExpenseDraft) {
    await uploadDraft(draft);
    setDrafts(await expenseStorage.list(draft.businessId));
    await load();
  }
  async function storeDraft(draft: ExpenseDraft) {
    await expenseStorage.put(draft);
    setDrafts(await expenseStorage.list(draft.businessId));
  }
  const run: RunExpenseAction = async (action) => {
    setWorking(true);
    setError("");
    setNotice("");
    const failure = await attempt(async () => setNotice(await action()));
    if (failure) setError(errorText(failure.cause));
    setWorking(false);
  };
  function syncPending() {
    if (!business) return;
    void run(async () => {
      for (const draft of await expenseStorage.pending(business.id)) await syncDraft(draft);
      return "Sincronización manual terminada.";
    });
  }
  function syncSingleDraft(draft: ExpenseDraft) {
    void run(async () => {
      await syncDraft(draft);
      return "Gasto sincronizado.";
    });
  }
  function linkExpenseToInventory(expenseId: string, movementId: string) {
    if (!business) return;
    void run(async () => {
      const result = await client!.rpc("link_business_expense_inventory", {
        p_business_id: business.id,
        p_expense_operation_id: expenseId,
        p_inventory_operation_id: movementId,
      });
      if (result.error) throw result.error;
      await load();
      return "Gasto y entrada vinculados; el enlace no registra otro gasto, existencia o salida.";
    });
  }
  async function openReceipt(path: string) {
    const result = await client!.storage.from("business-files").createSignedUrl(path, 60);
    if (result.error) setError(errorText(result.error));
    else window.open(result.data.signedUrl, "_blank", "noopener");
  }

  if (!client)
    return (
      <main className="mx-auto w-full max-w-[76rem] px-[clamp(20px,4vw,40px)] pt-6 pb-14">
        <PageHead eyebrow="Gestión" title="Gastos">
          <Lede>Configura el backend local para continuar.</Lede>
        </PageHead>
      </main>
    );

  const gate = access(loaded);
  const { person, ready } = gate;
  const pending = drafts.filter((draft) => draft.status === "pending");
  const entries = ready
    ? buildExpenseEntries({
        rows,
        drafts,
        links: loaded.inventoryLinks,
        business: ready.business,
      })
    : [];
  const selectedEntry = entries.find((entry) => entry.id === selectedId) ?? null;
  const unlinkedMovements = loaded.inventoryMovements.filter(
    (movement) =>
      !loaded.inventoryLinks.some((item) => item.inventory_operation_id === movement.operation_id),
  );
  const feedbackMessages = (
    <div className="mt-3 grid gap-1 text-[0.8125rem]">
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="text-foreground">
          {notice}
        </p>
      )}
    </div>
  );

  return (
    <BusinessFrame
      business={business}
      permissions={person}
      active="gastos"
      operator={
        ready
          ? ready.authorization.authorizedUsers.find((item) => item.id === ready.actorId)?.email
          : undefined
      }
      device={ready?.authorization.name}
      pending={ready ? { count: pending.length, scope: "negocio" } : undefined}
    >
      <main
        id="business-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-[76rem] px-[clamp(20px,4vw,40px)] pt-4 pb-16 outline-none min-[860px]:pt-8"
      >
        <PageHead eyebrow="Gestión" title="Gastos" className="mb-10!">
          <Lede>Registra lo que sale del negocio y consulta el historial.</Lede>
        </PageHead>
        {!ready ? (
          <>
            {gate.message}
            {feedbackMessages}
          </>
        ) : (
          <>
            <div className="grid items-start gap-x-12 gap-y-8 min-[900px]:grid-cols-[minmax(0,1fr)_24rem]">
              <div className="min-w-0">
                <ExpensesStrip
                  pendingCount={pending.length}
                  online={online}
                  working={working}
                  onSyncAll={syncPending}
                />
                <ExpensesHistory
                  entries={entries}
                  business={ready.business}
                  selectedId={selectedEntry?.id ?? null}
                  onSelect={(id) => setSelectedId((current) => (current === id ? null : id))}
                />
              </div>
              <aside
                aria-label={selectedEntry ? `Gasto: ${selectedEntry.concept}` : "Registrar gasto"}
                className="order-first min-w-0 rounded-lg border border-border bg-card p-5 min-[900px]:sticky min-[900px]:top-24 min-[900px]:order-last"
              >
                {selectedEntry ? (
                  <ExpenseDetail
                    entry={selectedEntry}
                    business={ready.business}
                    inventoryPermission={loaded.inventoryPermission}
                    unlinkedMovements={unlinkedMovements}
                    online={online}
                    working={working}
                    onNewExpense={() => setSelectedId(null)}
                    onOpenReceipt={(path) => void openReceipt(path)}
                    onSyncEntry={syncSingleDraft}
                    onLink={linkExpenseToInventory}
                  >
                    {feedbackMessages}
                  </ExpenseDetail>
                ) : (
                  <ExpenseForm
                    business={ready.business}
                    authorization={ready.authorization}
                    actorId={ready.actorId}
                    permissions={person}
                    cashRegisterId={cashRegisterId}
                    cashExpectedMinor={cashExpectedMinor}
                    online={online}
                    working={working}
                    run={run}
                    storeDraft={storeDraft}
                    syncDraft={syncDraft}
                  >
                    {feedbackMessages}
                  </ExpenseForm>
                )}
              </aside>
            </div>
            {loaded.inventoryPermission && (
              <InventoryLinker
                business={ready.business}
                rows={rows}
                movements={loaded.inventoryMovements}
                links={loaded.inventoryLinks}
                working={working}
                onLink={linkExpenseToInventory}
              />
            )}
          </>
        )}
      </main>
    </BusinessFrame>
  );
}
