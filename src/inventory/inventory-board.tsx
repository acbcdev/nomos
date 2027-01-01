import { useEffect, useState } from "react";
import { ArrowLeft, Plus, Settings2 } from "lucide-react";
import { Section } from "@/business/page";
import { RejectedOperations } from "@/business/rejected-operations";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/sync/keep";
import { ExpenseInventoryLinks } from "./expense-inventory-links";
import type { InventoryActions } from "./inventory-actions";
import { InventoryAdjustments } from "./inventory-adjustments";
import { InventoryCatalog } from "./inventory-catalog";
import { InventoryEntry } from "./inventory-entry";
import { InventoryLedger, ItemFicha } from "./inventory-ledger";
import type { Run } from "./inventory-model";
import { FeedbackBanner, InventoryDialog } from "./inventory-overlays";
import { InventoryStock } from "./inventory-stock";
import type { InventoryView } from "./inventory-view";
import { ProductRecipes } from "./product-recipes";

/** Stock and its movements; adding items and linking them lives behind «Administración». */
export function InventoryBoard({
  view,
  actions,
  online,
  onDiscard,
}: {
  view: InventoryView;
  actions: InventoryActions;
  online: boolean;
  onDiscard: (id: string) => void;
}) {
  const { business, items, canAdjust } = view;
  // Inicio links straight to where the first item is added.
  const [managing, setManaging] = useState(() => window.location.hash === "#administracion");
  const [dialog, setDialog] = useState<{ kind: "entry" | "adjust"; itemId?: string } | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const [result, setResult] = useState<ActionResult | null>(null);
  const active = items.filter((item) => item.active);
  const selected = active.find(({ id }) => id === selectedId);
  const close = () => setDialog(null);
  const openEntry = (itemId?: string) => setDialog({ kind: "entry", itemId });
  const openAdjust = (itemId?: string) => setDialog({ kind: "adjust", itemId });

  useEffect(() => {
    if (!result?.ok) return;
    const timer = setTimeout(() => setResult(null), 4000);
    return () => clearTimeout(timer);
  }, [result]);

  const run: Run = async (task) => {
    setWorking(true);
    const done = await task();
    setResult(done);
    setWorking(false);
    return done.ok;
  };
  const common = { locale: business.locale, initialItemId: dialog?.itemId, working, run };
  const administration = { disabled: working || !online, run };

  return (
    <>
      <div className="mb-8 flex flex-wrap items-center gap-2">
        {active.length > 0 && (
          <Button type="button" onClick={() => openEntry()}>
            <Plus data-icon="inline-start" aria-hidden="true" /> Registrar entrada
          </Button>
        )}
        {active.length > 0 && canAdjust && (
          <Button variant="outline" type="button" onClick={() => openAdjust()}>
            Ajustar
          </Button>
        )}
        {!managing && (
          <Button variant="outline" type="button" onClick={() => setManaging(true)}>
            <Settings2 data-icon="inline-start" aria-hidden="true" /> Administración
          </Button>
        )}
      </div>
      <RejectedOperations
        label="Inventario por resolver"
        rejected={view.rejected}
        onDiscard={onDiscard}
      />
      {managing ? (
        <Section
          id="administracion-inventario"
          title="Administración"
          action={
            <Button type="button" variant="outline" size="sm" onClick={() => setManaging(false)}>
              <ArrowLeft size={15} aria-hidden="true" /> Volver al inventario
            </Button>
          }
        >
          {!online && (
            <p className="mb-4 text-[0.8125rem] text-warn">La administración necesita conexión.</p>
          )}
          <InventoryCatalog
            {...administration}
            uncontrolled={view.uncontrolled}
            onAdd={actions.addItem}
          />
          <ProductRecipes
            {...administration}
            products={view.prepared}
            recipes={view.recipes}
            onLink={actions.linkRecipe}
          />
          <ExpenseInventoryLinks {...administration} view={view} onLink={actions.linkExpense} />
        </Section>
      ) : (
        <>
          {selected && (
            <ItemFicha
              key={selected.id}
              item={selected}
              locale={business.locale}
              canAdjust={canAdjust}
              onOpenEntry={openEntry}
              onOpenAdjust={openAdjust}
              onClear={() => setSelectedId(null)}
            />
          )}
          <div className="grid items-start gap-x-12 gap-y-10 min-[960px]:grid-cols-[minmax(0,1fr)_22rem]">
            {/* On a phone what there is comes before how it got there. */}
            <div className="min-w-0 max-[959px]:order-last">
              <InventoryLedger
                business={business}
                items={items}
                movements={view.movements}
                selectedItem={selected}
              />
            </div>
            <div className="min-w-0 min-[960px]:sticky min-[960px]:top-24">
              <InventoryStock
                items={active}
                locale={business.locale}
                selectedId={selected?.id ?? null}
                onInspect={(id) => setSelectedId(selectedId === id ? null : id)}
                onReplenish={openEntry}
                onAddItem={() => setManaging(true)}
              />
            </div>
          </div>
        </>
      )}
      {dialog && (
        <InventoryDialog
          title={dialog.kind === "entry" ? "Registrar entrada" : "Registrar ajuste"}
          error={result?.ok === false ? result.message : ""}
          onClose={close}
        >
          {dialog.kind === "entry" ? (
            <InventoryEntry
              {...common}
              items={active}
              currency={business.currency}
              onRecord={actions.recordEntry}
              onDone={close}
            />
          ) : (
            <InventoryAdjustments
              {...common}
              items={active}
              returnable={view.returnable}
              online={online}
              onAdjust={actions.adjust}
              onDone={close}
            />
          )}
        </InventoryDialog>
      )}
      {!(dialog && result?.ok === false) && (
        <FeedbackBanner result={result} onClose={() => setResult(null)} />
      )}
    </>
  );
}
