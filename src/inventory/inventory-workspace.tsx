import type { ReactNode } from "react";
import { ArrowLeft, CloudOff } from "lucide-react";
import type { BackendClient } from "@/business/business-types";
import { Section } from "@/business/page";
import { Button } from "@/components/ui/button";
import { DeviceAllocations } from "./device-allocations";
import { ExpenseInventoryLinks } from "./expense-inventory-links";
import { canAdjust, canRecordEntries } from "./inventory-access";
import { InventoryCatalog } from "./inventory-catalog";
import { InventoryLedger, ItemFicha } from "./inventory-ledger";
import type { Feedback } from "./inventory-model";
import { InventoryStock } from "./inventory-stock";
import { PendingEntries } from "./pending-entries";
import { ProductRecipes } from "./product-recipes";
import type { InventoryData } from "./use-inventory";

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
  client,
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
  const section = { client, business, feedback, onSaved: data.load };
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
            href="/entrar"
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
