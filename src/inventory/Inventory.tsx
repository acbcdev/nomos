import { useRef, useState } from "react";
import type { ReactNode, RefObject } from "react";
import { ClipboardList, CloudOff, Plus, Settings2, X } from "lucide-react";
import { BusinessFrame } from "@/business/BusinessFrame";
import { Lede, PageHead, Section } from "@/business/page";
import { Button } from "@/components/ui/button";
import { attempt } from "@/lib/utils";
import { useOnline } from "@/lib/use-online";
import { errorText, type Feedback } from "./inventory-types";
import {
  DeviceAllocations,
  ExpenseInventoryLinks,
  InventoryCatalog,
  ProductRecipes,
} from "./InventoryAdministration";
import {
  InventoryAdjustments,
  ReactivationCount,
  type AdjustmentHandle,
} from "./InventoryAdjustments";
import { InventoryEntry, PendingEntries, type EntryHandle } from "./InventoryEntry";
import { InventoryHistory } from "./InventoryHistory";
import { InventoryLedger, ItemFicha } from "./InventoryLedger";
import { InventoryStock } from "./InventoryStock";
import { client, useInventory } from "./use-inventory";
import "../business/business.css";
import "./inventory.css";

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

function InventoryManagement({ children }: { children: ReactNode }) {
  return (
    <Section
      id="administracion-inventario"
      title="Administración y ajustes"
      action={<Settings2 size={18} className="text-muted-foreground" aria-hidden="true" />}
      className="mt-12"
    >
      <p className="mb-4 text-[0.875rem] text-muted-foreground">
        Catálogo, recetas, cupos por celular y correcciones de existencias.
      </p>
      {children}
    </Section>
  );
}

function InventoryWorkspace({
  data,
  feedback,
  selectedItemId,
  onSelectItem,
  onOpenEntry,
  onOpenAdjust,
  entry,
  adjustment,
}: {
  data: InventoryData;
  feedback: Feedback;
  selectedItemId: string | null;
  onSelectItem: (itemId: string | null) => void;
  onOpenEntry: (itemId?: string) => void;
  onOpenAdjust: (itemId?: string) => void;
  entry: RefObject<EntryHandle | null>;
  adjustment: RefObject<AdjustmentHandle | null>;
}) {
  const business = data.business;
  if (!client || !business) return null;
  const { items } = data;
  const { online } = feedback;
  const canRecord = canRecordEntries(data);
  const canDoAdjust = canAdjust(data);
  const pendingDrafts = data.drafts.filter((draft) => draft.status === "pending");
  const selectedItem = items.find((item) => item.id === selectedItemId && item.active);
  const section = { client, business, feedback, onSaved: data.load };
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
      <div className="mt-10">
        <InventoryEntry
          ref={entry}
          client={client}
          business={business}
          items={items}
          authorization={data.authorization}
          actor={data.actor}
          canRecord={canRecord}
          feedback={feedback}
          onDraftsChange={data.refreshDrafts}
          onSyncDraft={data.syncDraft}
        />
      </div>
      <InventoryManagement>
        <InventoryCatalog {...section} products={data.products} />
        <ProductRecipes
          {...section}
          products={data.products}
          recipes={data.inventoryRecipes}
          links={data.productRecipeLinks}
        />
        <DeviceAllocations {...section} items={items} allocations={data.allocations} />
        {canDoAdjust && (
          <InventoryAdjustments
            ref={adjustment}
            client={client}
            business={business}
            items={items}
            adjustments={data.adjustments}
            returnableItems={data.returnableItems}
            authorization={data.authorization}
            actor={data.actor}
            feedback={feedback}
            onRecorded={data.load}
          />
        )}
        <ExpenseInventoryLinks
          {...section}
          expenses={data.expenses}
          movements={data.movements}
          links={data.links}
        />
      </InventoryManagement>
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
  if (!data.session)
    return (
      <p className="rounded-lg border border-border bg-card p-5">
        Inicia sesión en{" "}
        <a href="/configuracion" className="font-semibold underline underline-offset-[3px]">
          Configuración
        </a>
        .
      </p>
    );
  if (data.offlineSnapshotMissing)
    return (
      <p className="rounded-lg border border-border bg-card p-5">
        No hay existencias guardadas en este dispositivo. Conéctate para consultar Inventario.
      </p>
    );
  if (!business)
    return (
      <p className="rounded-lg border border-border bg-card p-5">
        No hay un negocio disponible. Revisa tu acceso en{" "}
        <a href="/configuracion" className="font-semibold underline underline-offset-[3px]">
          Configuración
        </a>
        .
      </p>
    );
  if (!data.permissions?.["inventory.write"])
    return (
      <p className="rounded-lg border border-border bg-card p-5">
        No tienes permiso para consultar Inventario. Pide a la persona que administra el negocio que
        revise tu acceso.
      </p>
    );
  if (!business.enabled_modules.includes("inventario"))
    return (
      <>
        <p className="rounded-lg border border-border bg-card p-5">
          Inventario está desactivado. Su historial se conserva.
        </p>
        {client && (
          <ReactivationCount
            client={client}
            business={business}
            items={data.items}
            feedback={feedback}
          />
        )}
      </>
    );
  return workspace;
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
    <div className="inventory-feedback" data-error={Boolean(error)}>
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
  const entry = useRef<EntryHandle>(null);
  const adjustment = useRef<AdjustmentHandle>(null);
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
  const openEntry = (itemId?: string) => entry.current?.open(itemId);
  const openAdjust = (itemId?: string) => adjustment.current?.open(itemId);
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
        className="inventory-page mx-auto w-full max-w-[76rem] px-[clamp(20px,4vw,40px)] pt-4 pb-20 outline-none min-[860px]:pt-8"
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
              <a
                href="#administracion-inventario"
                className="inline-flex min-h-10 items-center px-3 text-[0.8125rem] font-semibold text-muted-foreground underline decoration-border underline-offset-[3px] hover:text-foreground"
              >
                Administración
              </a>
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
                data={data}
                feedback={feedback}
                selectedItemId={selectedItemId}
                onSelectItem={setSelectedItemId}
                entry={entry}
                adjustment={adjustment}
                onOpenEntry={openEntry}
                onOpenAdjust={openAdjust}
              />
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
