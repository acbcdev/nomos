import { Button } from "@/components/ui/button";
import { Card, ItemCard } from "@/components/ui/card";
import type { Business, Feedback, InventoryItem } from "./inventory-model";
import { inventoryStorage, type InventoryDraft } from "./storage";
import type { SyncResult } from "./use-inventory-entry";

export function PendingEntries({
  business,
  drafts,
  items,
  feedback,
  onSyncDraft,
}: {
  business: Business;
  drafts: InventoryDraft[];
  items: InventoryItem[];
  feedback: Feedback;
  onSyncDraft: (draft: InventoryDraft) => Promise<SyncResult>;
}) {
  async function syncPending() {
    await feedback.perform(async () => {
      let incomplete = false;
      for (const draft of await inventoryStorage.pending(business.id)) {
        const result = await onSyncDraft(draft);
        incomplete =
          incomplete || (draft.movementKind === "purchase" && result?.quantity_base === null);
      }
      feedback.confirm(
        incomplete
          ? "Sincronización manual terminada. Hay compras sin contenido conocido; no se inventó cantidad ni costo unitario."
          : "Sincronización manual terminada.",
      );
    });
  }

  if (!drafts.length) return null;
  return (
    <Card
      className="scroll-mt-24 focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-ring"
      id="entradas-pendientes"
      tabIndex={-1}
    >
      <h2>Entradas pendientes</h2>
      {drafts.map((draft) => (
        <ItemCard key={draft.operationId}>
          <strong>
            {items.find((item) => item.id === draft.itemId)?.name ?? "Artículo guardado"}
          </strong>
          <p>
            {draft.movementKind === "purchase"
              ? `${draft.packageCount} paquete(s)${draft.packageContent ? ` · ${draft.packageContent} ${draft.packageUnit} cada uno` : ""}`
              : `${draft.quantity} ${draft.unit}`}{" "}
            · Pendiente de sincronizar
          </p>
        </ItemCard>
      ))}
      <Button
        type="button"
        disabled={feedback.working || !feedback.online}
        onClick={() => void syncPending()}
      >
        Sincronizar ahora
      </Button>
    </Card>
  );
}
