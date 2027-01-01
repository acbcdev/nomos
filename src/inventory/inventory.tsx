import { useState } from "react";
import type { ReactNode } from "react";
import { ClipboardList, Plus, Settings2 } from "lucide-react";
import { BusinessFrame } from "@/business/business-frame";
import { ModuleAccessNotice } from "@/business/module-access";
import { Lede, PageHead } from "@/business/page";
import { Button } from "@/components/ui/button";
import { attempt } from "@/lib/utils";
import { useOnline } from "@/lib/use-online";
import { canAdjust, canRecordEntries, isReady } from "./inventory-access";
import { InventoryAdjustments, ReactivationCount } from "./inventory-adjustments";
import { InventoryEntry } from "./inventory-entry";
import { InventoryHistory } from "./inventory-history";
import { errorText, type Feedback } from "./inventory-model";
import { FeedbackBanner, InventoryDialog } from "./inventory-overlays";
import { InventoryWorkspace } from "./inventory-workspace";
import { client, useInventory, type InventoryData } from "./use-inventory";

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
