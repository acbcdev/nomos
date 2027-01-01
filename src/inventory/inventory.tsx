import { useState } from "react";
import type { ReactNode } from "react";
import { ArrowLeft, ClipboardList, CloudOff, Plus, Settings2, X } from "lucide-react";
import type { BackendClient } from "@/business/business-types";
import { BusinessFrame } from "@/business/business-frame";
import { ModuleAccessNotice } from "@/business/module-access";
import { Lede, PageHead, Section } from "@/business/page";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { attempt } from "@/lib/utils";
import { useOnline } from "@/lib/use-online";
import { errorText, type Feedback } from "./inventory-model";
import {
  DeviceAllocations,
  ExpenseInventoryLinks,
  InventoryCatalog,
  ProductRecipes,
} from "./inventory-administration";
import { InventoryAdjustments, ReactivationCount } from "./inventory-adjustments";
import { InventoryEntry, PendingEntries } from "./inventory-entry";
import { InventoryHistory } from "./inventory-history";
import { InventoryLedger, ItemFicha } from "./inventory-ledger";
import { InventoryStock } from "./inventory-stock";
import { client, useInventory } from "./use-inventory";

type InventoryData = ReturnType<typeof useInventory>;

function canRecordEntries(data: InventoryData) {
  const { authorization, actor } = data;
  return Boolean(
    data.permissions?.["inventory.write"] &&
    authorization?.status === "authorized" &&
    !data.authorizationExpired &&
    authorization.authorizedUsers.find((person) => person.id === actor)?.permissions[
      "inventory.write"
    ],
  );
}

function canAdjust(data: InventoryData) {
  return Boolean(
    data.authorization?.authorizedUsers.find((person) => person.id === data.actor)?.permissions[
      "inventory.adjust"
    ],
  );
}

function isReady(data: InventoryData) {
  return (
    !data.loading &&
    !data.loadError &&
    !data.offlineSnapshotMissing &&
    Boolean(data.business?.enabled_modules.includes("inventario")) &&
    Boolean(data.permissions?.["inventory.write"])
  );
}

function InventoryManagement({ onBack, children }: { onBack: () => void; children: ReactNode }) {
  return (
    <Section
      id="administracion-inventario"
      title="Administración"
      action={
        <Button type="button" variant="outline" size="sm" onClick={onBack}>
          <ArrowLeft size={15} aria-hidden="true" />
          Volver al inventario
        </Button>
      }
    >
      <p className="mb-4 text-[0.875rem] text-muted-foreground">
        Catálogo, recetas, cupos por dispositivo y vínculos con gastos.
      </p>
      {children}
    </Section>
  );
}

export type InventoryWorkspaceProps = {
  client: BackendClient;
  data: InventoryData;
  feedback: Feedback;
  view: "ledger" | "admin";
  selectedItemId: string | null;
  onSelectItem: (itemId: string | null) => void;
  onOpenEntry: (itemId?: string) => void;
  onOpenAdjust: (itemId?: string) => void;
  onExitAdmin: () => void;
};

export function InventoryWorkspace({
  client: activeClient,
  data,
  feedback,
  view,
  selectedItemId,
  onSelectItem,
  onOpenEntry,
  onOpenAdjust,
  onExitAdmin,
}: InventoryWorkspaceProps) {
  const business = data.business;
  if (!business) return null;
  const { items } = data;
  const { online } = feedback;
  const canRecord = canRecordEntries(data);
  const canDoAdjust = canAdjust(data);
  const pendingDrafts = data.drafts.filter((draft) => draft.status === "pending");
  const selectedItem = items.find((item) => item.id === selectedItemId && item.active);
  const section = { client: activeClient, business, feedback, onSaved: data.load };
  if (view === "admin") {
    return (
      <InventoryManagement onBack={onExitAdmin}>
        <InventoryCatalog {...section} products={data.products} />
        <ProductRecipes
          {...section}
          products={data.products}
          recipes={data.inventoryRecipes}
          links={data.productRecipeLinks}
        />
        <DeviceAllocations {...section} items={items} allocations={data.allocations} />
        <ExpenseInventoryLinks
          {...section}
          expenses={data.expenses}
          movements={data.movements}
          links={data.links}
        />
      </InventoryManagement>
    );
  }
  return (
    <>
      {!online && (
        <p className="mb-4 flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-3 text-[0.8125rem] text-warn">
          <CloudOff size={17} aria-hidden="true" /> Sin conexión · cambios locales. Ves el último
          saldo confirmado; las entradas pendientes no cambian ese saldo.
        </p>
      )}
      {!canRecord && items.some((item) => item.active) && (
        <p className="mb-4 rounded-lg border border-border bg-card px-4 py-3 text-[0.8125rem] text-muted-foreground">
          Para registrar una entrada, necesitas una autorización vigente y una sesión local en{" "}
          <a
            href="/configuracion#dispositivos"
            className="font-semibold text-foreground underline decoration-border underline-offset-[3px]"
          >
            Preparar dispositivo
          </a>
          .
        </p>
      )}
      {!canDoAdjust && items.some((item) => item.active) && (
        <p className="mb-4 text-[0.8125rem] text-muted-foreground">
          Registrar ajustes requiere «Registrar mermas y devoluciones físicas».
        </p>
      )}
      <div className="grid items-start gap-x-12 gap-y-10 min-[960px]:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0">
          {selectedItem && (
            <ItemFicha
              item={selectedItem}
              locale={business.locale}
              canRecord={canRecord}
              canAdjust={canDoAdjust}
              onOpenEntry={onOpenEntry}
              onOpenAdjust={onOpenAdjust}
              onClear={() => onSelectItem(null)}
            />
          )}
          <PendingEntries
            business={business}
            drafts={pendingDrafts}
            items={items}
            feedback={feedback}
            onSyncDraft={data.syncDraft}
          />
          <InventoryLedger
            business={business}
            items={items}
            movements={data.movements}
            adjustments={data.adjustments}
            drafts={pendingDrafts}
            selectedItem={selectedItem}
            online={online}
            working={feedback.working}
            onSyncDraft={(draft) =>
              void feedback.perform(async () => {
                await data.syncDraft(draft);
                feedback.confirm("Entrada sincronizada.");
              })
            }
          />
        </div>
        <div className="min-w-0 min-[960px]:sticky min-[960px]:top-24">
          <InventoryStock
            items={items}
            pendingCount={pendingDrafts.length}
            online={online}
            selectedId={selectedItem?.id ?? null}
            onInspect={(itemId) => onSelectItem(selectedItemId === itemId ? null : itemId)}
            onReplenish={canRecord ? onOpenEntry : undefined}
          />
        </div>
      </div>
    </>
  );
}

function InventoryBody({
  data,
  feedback,
  workspace,
}: {
  data: InventoryData;
  feedback: Feedback;
  workspace: ReactNode;
}) {
  const { business } = data;
  if (data.loading)
    return (
      <p
        className="rounded-lg border border-border bg-card p-5 text-muted-foreground"
        role="status"
      >
        Cargando Inventario…
      </p>
    );
  if (data.loadError)
    return (
      <div className="rounded-lg border border-border bg-card p-5">
        <p role="alert">No se pudo cargar Inventario. {data.loadError}</p>
        <Button type="button" className="mt-3" onClick={() => location.reload()}>
          Volver a intentar
        </Button>
      </div>
    );
  if (!data.session) return <ModuleAccessNotice cause={{ kind: "no-session" }} />;
  if (data.offlineSnapshotMissing)
    return (
      <p className="rounded-lg border border-border bg-card p-5">
        No hay existencias guardadas en este dispositivo. Conéctate para consultar Inventario.
      </p>
    );
  if (!business) return <ModuleAccessNotice cause={{ kind: "no-business" }} />;
  if (!data.permissions?.["inventory.write"]) {
    const operator = data.authorization?.authorizedUsers.find((u) => u.id === data.actor)?.email;
    return (
      <ModuleAccessNotice
        cause={{
          kind: "no-permission",
          moduleName: "Inventario",
          permissionLabel: "Operar Inventario",
          operator,
          device: data.authorization?.name,
          canSwitchPerson: (data.authorization?.authorizedUsers.length ?? 0) > 1,
        }}
      />
    );
  }
  if (!business.enabled_modules.includes("inventario"))
    return (
      <ModuleAccessNotice cause={{ kind: "module-disabled", moduleName: "Inventario" }}>
        {client && (
          <div className="mt-6">
            <ReactivationCount
              client={client}
              business={business}
              items={data.items}
              feedback={feedback}
            />
          </div>
        )}
      </ModuleAccessNotice>
    );
  return workspace;
}

function InventoryDialog({
  title,
  error,
  onClose,
  children,
}: {
  title: string;
  error: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="font-serif text-[1.375rem] font-normal">{title}</DialogTitle>
        </DialogHeader>
        {error && (
          <p
            role="alert"
            className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-[0.8125rem] text-destructive"
          >
            {error}
          </p>
        )}
        {children}
      </DialogContent>
    </Dialog>
  );
}

function FeedbackBanner({
  error,
  notice,
  onClose,
}: {
  error: string;
  notice: string;
  onClose: () => void;
}) {
  if (!error && !notice) return null;
  return (
    <div
      className="fixed right-4 bottom-4 z-10 flex w-[min(calc(100%-32px),460px)] items-center justify-between gap-2 rounded-lg border border-[color-mix(in_oklab,var(--ok)_32%,var(--border))] bg-[color-mix(in_oklab,var(--ok)_14%,var(--card))] py-[9px] pr-[7px] pl-3 text-[0.8125rem] font-semibold text-foreground shadow-[0_4px_14px_rgb(0_0_0/0.1)] data-[error=true]:border-[color-mix(in_oklab,var(--destructive)_35%,var(--border))] data-[error=true]:bg-[color-mix(in_oklab,var(--destructive)_12%,var(--card))] data-[error=true]:text-destructive [&_button]:grid [&_button]:size-11 [&_button]:flex-none [&_button]:place-items-center [&_button]:rounded-lg [&_button:hover]:bg-[color-mix(in_oklab,var(--foreground)_8%,transparent)]"
      data-error={Boolean(error)}
    >
      {error ? <p role="alert">{error}</p> : <p role="status">{notice}</p>}
      <button type="button" aria-label="Cerrar aviso" onClick={onClose}>
        <X size={19} aria-hidden="true" />
      </button>
    </div>
  );
}

export function Inventory() {
  const data = useInventory();
  const online = useOnline();
  const [view, setView] = useState<"ledger" | "admin">("ledger");
  const [entryDialog, setEntryDialog] = useState<{ itemId?: string } | null>(null);
  const [adjustDialog, setAdjustDialog] = useState<{ itemId?: string } | null>(null);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [history, setHistory] = useState<{ itemId?: string } | null>(null);
  const [working, setWorking] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");

  async function perform(task: () => Promise<void>, { keepNotice = false } = {}) {
    setWorking(true);
    setError("");
    if (!keepNotice) setNotice("");
    const failure = await attempt(task);
    if (failure) setError(errorText(failure.cause));
    setWorking(false);
  }

  if (!client)
    return (
      <main className="mx-auto w-full max-w-[76rem] px-[clamp(20px,4vw,40px)] pt-6 pb-14">
        <PageHead eyebrow="Gestión" title="Inventario">
          <Lede>Configura el backend local para continuar.</Lede>
        </PageHead>
      </main>
    );
  const feedback: Feedback = { working, online, perform, fail: setError, confirm: setNotice };
  const ready = isReady(data);
  const openEntry = (itemId?: string) => setEntryDialog({ itemId });
  const openAdjust = (itemId?: string) => setAdjustDialog({ itemId });
  const items = data.items;
  const activeCount = data.drafts.filter((draft) => draft.status === "pending").length;
  const operator = data.authorization?.authorizedUsers.find((u) => u.id === data.actor)?.email;
  return (
    <BusinessFrame
      business={data.business}
      permissions={data.permissions}
      active="inventario"
      operator={operator}
      device={data.authorization?.name}
      pending={data.business && data.actor ? { count: activeCount, scope: "negocio" } : undefined}
    >
      <main
        id="business-content"
        tabIndex={-1}
        className="**:data-[slot=item-card]:my-2 **:data-[slot=item-card]:rounded-lg **:data-[slot=item-card]:px-[13px] **:data-[slot=item-card]:py-2.5 [&_[data-slot=card]_p]:text-[0.875rem] mx-auto w-full max-w-[76rem] px-[clamp(20px,4vw,40px)] pt-4 pb-20 outline-none min-[860px]:pt-8"
      >
        <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
          <PageHead eyebrow="Gestión" title="Inventario" className="mb-0!">
            <Lede>Movimientos recientes, existencias confirmadas y reposición.</Lede>
          </PageHead>
          {ready && (
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" type="button" onClick={() => setHistory({})}>
                <ClipboardList data-icon="inline-start" aria-hidden="true" /> Movimientos
              </Button>
              <Button
                variant={view === "admin" ? "secondary" : "outline"}
                type="button"
                onClick={() => setView((current) => (current === "admin" ? "ledger" : "admin"))}
              >
                <Settings2 data-icon="inline-start" aria-hidden="true" />
                {view === "admin" ? "Ver inventario" : "Administración"}
              </Button>
              {items.some((item) => item.active) && canAdjust(data) && (
                <Button variant="outline" type="button" onClick={() => openAdjust()}>
                  Ajustar
                </Button>
              )}
              {items.some((item) => item.active) && canRecordEntries(data) && (
                <Button type="button" onClick={() => openEntry()}>
                  <Plus data-icon="inline-start" aria-hidden="true" /> Registrar entrada
                </Button>
              )}
            </div>
          )}
        </div>
        <InventoryBody
          data={data}
          feedback={feedback}
          workspace={
            <>
              <InventoryWorkspace
                client={client}
                data={data}
                feedback={feedback}
                view={view}
                selectedItemId={selectedItemId}
                onSelectItem={setSelectedItemId}
                onOpenEntry={openEntry}
                onOpenAdjust={openAdjust}
                onExitAdmin={() => setView("ledger")}
              />
              {data.business && entryDialog !== null && (
                <InventoryDialog
                  title="Registrar entrada"
                  error={error}
                  onClose={() => setEntryDialog(null)}
                >
                  <InventoryEntry
                    key={entryDialog.itemId ?? "all"}
                    client={client}
                    business={data.business}
                    items={items}
                    authorization={data.authorization}
                    actor={data.actor}
                    canRecord={canRecordEntries(data)}
                    feedback={{
                      ...feedback,
                      confirm: (message) => {
                        setNotice(message);
                        setEntryDialog(null);
                      },
                    }}
                    initialItemId={entryDialog.itemId}
                    onDraftsChange={data.refreshDrafts}
                    onSyncDraft={data.syncDraft}
                  />
                </InventoryDialog>
              )}
              {data.business && adjustDialog !== null && canAdjust(data) && (
                <InventoryDialog
                  title="Registrar ajuste"
                  error={error}
                  onClose={() => setAdjustDialog(null)}
                >
                  <InventoryAdjustments
                    key={adjustDialog.itemId ?? "all"}
                    client={client}
                    business={data.business}
                    items={items}
                    adjustments={data.adjustments}
                    returnableItems={data.returnableItems}
                    authorization={data.authorization}
                    actor={data.actor}
                    feedback={{
                      ...feedback,
                      confirm: (message) => {
                        setNotice(message);
                        setAdjustDialog(null);
                      },
                    }}
                    initialItemId={adjustDialog.itemId}
                    onRecorded={data.load}
                  />
                </InventoryDialog>
              )}
              <InventoryHistory
                open={history !== null}
                onOpenChange={(open) => {
                  if (!open) setHistory(null);
                }}
                item={items.find((item) => item.id === history?.itemId)}
                items={items}
                entries={data.movements}
                adjustments={data.adjustments}
                online={online}
              />
            </>
          }
        />
        <FeedbackBanner
          error={error}
          notice={notice}
          onClose={() => {
            setError("");
            setNotice("");
          }}
        />
      </main>
    </BusinessFrame>
  );
}
