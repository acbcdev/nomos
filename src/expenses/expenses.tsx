import { useState } from "react";
import { BusinessFrame } from "@/business/business-frame";
import { ModuleAccessNotice } from "@/business/module-access";
import { Lede, PageHead, PageLoading } from "@/business/page";
import { useOnline } from "@/lib/use-online";
import { ExpenseDetail } from "./expense-detail";
import { ExpenseForm } from "./expense-form";
import { buildExpenseEntries } from "./expense-views";
import { ExpensesHistory } from "./expenses-history";
import { ExpensesStrip } from "./expenses-strip";
import { InventoryLinker } from "./inventory-linker";
import { client, type LoadedExpenses } from "./read-expenses";
import { useExpenses } from "./use-expenses";

function access(loaded: LoadedExpenses) {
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
            detail: "Entra con tu PIN para registrar gastos.",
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
  const {
    loaded,
    loading,
    working,
    notice,
    error,
    run,
    storeDraft,
    syncDraft,
    syncPending,
    syncSingleDraft,
    linkExpenseToInventory,
    openReceipt,
  } = useExpenses();
  const { business, rows, drafts, cashRegisterId, cashExpectedMinor } = loaded;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const online = useOnline();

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
        {loading ? (
          <PageLoading label="Cargando gastos…" />
        ) : !ready ? (
          <>
            {/* When reading failed, why is in the error: nothing is known about the access. */}
            {(loaded.session || !error) && gate.message}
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
