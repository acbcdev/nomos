import { useRef, useState } from "react";
import type { ReactNode, RefObject } from "react";
import { ClipboardList, CloudOff, Plus, Settings2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BusinessFrame } from "@/business/BusinessFrame";
import { attempt } from "@/lib/utils";
import { useOnline } from "@/lib/use-online";
import { errorText, type Feedback } from "./inventory-types";
import {
  DeviceAllocations,
  ExpenseInventoryLinks,
  InventoryCatalog,
  ProductRecipes,
} from "./InventoryAdministration";
import { InventoryAdjustments, ReactivationCount } from "./InventoryAdjustments";
import { InventoryEntry, PendingEntries, type EntryHandle } from "./InventoryEntry";
import { InventoryHistory } from "./InventoryHistory";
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
    <div className="inventory-management" aria-labelledby="inventory-management-title">
      <header>
        <Settings2 size={20} aria-hidden="true" />
        <div>
          <h2 id="inventory-management-title">Administración y ajustes</h2>
          <p>Catálogo, recetas, cupos y correcciones de existencias.</p>
        </div>
      </header>
      {children}
    </div>
  );
}

function InventoryWorkspace({
  data,
  feedback,
  onOpenEntry,
  onInspect,
  entry,
}: {
  data: InventoryData;
  feedback: Feedback;
  onOpenEntry: (itemId?: string) => void;
  onInspect: (itemId: string) => void;
  entry: RefObject<EntryHandle | null>;
}) {
  const business = data.business;
  if (!client || !business) return null;
  const { items } = data;
  const { online } = feedback;
  const canRecord = canRecordEntries(data);
  const pendingDrafts = data.drafts.filter((draft) => draft.status === "pending");
  const section = { client, business, feedback, onSaved: data.load };
  return (
    <>
      {!online && (
        <p className="inventory-offline">
          <CloudOff size={17} aria-hidden="true" /> Sin conexión · cambios locales. Ves el último
          saldo confirmado; las entradas pendientes no cambian ese saldo.
        </p>
      )}
      {!canRecord && items.some((item) => item.active) && (
        <p className="inventory-entry-note">
          Para registrar una entrada, necesitas una autorización vigente y una sesión local en{" "}
          <a href="/configuracion#dispositivos">Preparar dispositivo</a>.
        </p>
      )}
      <InventoryStock
        items={items}
        pendingCount={pendingDrafts.length}
        online={online}
        onInspect={onInspect}
        onReplenish={canRecord ? onOpenEntry : undefined}
      />
      <PendingEntries
        business={business}
        drafts={pendingDrafts}
        items={items}
        feedback={feedback}
        onSyncDraft={data.syncDraft}
      />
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
      <InventoryManagement>
        <InventoryCatalog {...section} products={data.products} />
        <ProductRecipes
          {...section}
          products={data.products}
          recipes={data.inventoryRecipes}
          links={data.productRecipeLinks}
        />
        <DeviceAllocations {...section} items={items} allocations={data.allocations} />
        {canAdjust(data) && (
          <InventoryAdjustments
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
      <p className="inventory-state" role="status">
        Cargando Inventario…
      </p>
    );
  if (data.loadError)
    return (
      <div className="inventory-state">
        <p role="alert">No se pudo cargar Inventario. {data.loadError}</p>
        <Button type="button" onClick={() => location.reload()}>
          Volver a intentar
        </Button>
      </div>
    );
  if (!data.session)
    return (
      <p className="inventory-state">
        Inicia sesión en <a href="/configuracion">Configuración</a>.
      </p>
    );
  if (data.offlineSnapshotMissing)
    return (
      <p className="inventory-state">
        No hay existencias guardadas en este dispositivo. Conéctate para consultar Inventario.
      </p>
    );
  if (!business)
    return (
      <p className="inventory-state">
        No hay un negocio disponible. Revisa tu acceso en <a href="/configuracion">Configuración</a>
        .
      </p>
    );
  if (!data.permissions?.["inventory.write"])
    return (
      <p className="inventory-state">
        No tienes permiso para consultar Inventario. Pide a la persona que administra el negocio que
        revise tu acceso.
      </p>
    );
  if (!business.enabled_modules.includes("inventario"))
    return (
      <>
        <p className="inventory-state">Inventario está desactivado. Su historial se conserva.</p>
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
      <main className="inventory-page">
        <div className="inventory-main">
          <section className="inventory-state">
            <h1>Inventario</h1>
            <p>Configura el backend local para continuar.</p>
          </section>
        </div>
      </main>
    );
  const feedback: Feedback = { working, online, perform, fail: setError, confirm: setNotice };
  const ready = isReady(data);
  const openEntry = (itemId?: string) => entry.current?.open(itemId);
  const items = data.items;
  return (
    <BusinessFrame business={data.business} permissions={data.permissions} active="inventario">
      <main id="business-content" className="inventory-page">
        <div className="inventory-main">
          <div className="inventory-intro">
            <div>
              <p className="inventory-kicker">Operación / Inventario</p>
              <h1>
                Inventario<span aria-hidden="true">.</span>
              </h1>
              <p>Consulta el saldo confirmado y registra la reposición desde la lista.</p>
            </div>
            {ready && (
              <div className="inventory-actions">
                <Button variant="outline" type="button" onClick={() => setHistory({})}>
                  <ClipboardList data-icon="inline-start" aria-hidden="true" /> Movimientos
                </Button>
                {items.some((item) => item.active) && canRecordEntries(data) && (
                  <Button type="button" className="inventory-primary" onClick={() => openEntry()}>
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
                  entry={entry}
                  onOpenEntry={openEntry}
                  onInspect={(itemId) => setHistory({ itemId })}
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
        </div>
      </main>
    </BusinessFrame>
  );
}
