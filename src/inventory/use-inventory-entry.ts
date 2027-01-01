import { useEffect, useEffectEvent, useState, type FormEvent } from "react";
import type { BackendClient } from "@/business/business-types";
import type { LocalDeviceAuthorization } from "@/devices/local-authorization";
import {
  errorText,
  type Business,
  type Feedback,
  type InventoryItem,
  type Presentation,
  type Unit,
} from "./inventory-model";
import { inventoryStorage, type InventoryDraft } from "./storage";

export type EntryKind = "purchase" | "manual_entry";
export type SyncResult = { quantity_base: number | null } | null | undefined;

export type InventoryEntryInput = {
  client: BackendClient;
  business: Business;
  items: InventoryItem[];
  authorization: LocalDeviceAuthorization | null;
  actor: string | null;
  feedback: Feedback;
  initialItemId?: string;
  onDraftsChange: (businessId: string) => Promise<void>;
  onSyncDraft: (draft: InventoryDraft) => Promise<SyncResult>;
};

function canWriteEntries(
  business: Business,
  authorization: LocalDeviceAuthorization | null,
  actor: string | null,
) {
  return Boolean(
    business.enabled_modules.includes("inventario") &&
    authorization &&
    actor &&
    authorization.status === "authorized" &&
    authorization.expiresAt > Date.now() &&
    authorization.authorizedUsers.find((person) => person.id === actor)?.permissions[
      "inventory.write"
    ],
  );
}

function entryNotice(online: boolean, result: SyncResult) {
  if (!online) return "Entrada guardada en este celular. Pendiente de sincronizar.";
  return result?.quantity_base === null
    ? "Compra guardada sin cantidad física conocida. Completa la presentación cuando tengas el dato."
    : "Entrada registrada; la cantidad se convirtió a la unidad base del artículo.";
}

/** State of the entry form, its saved presentations, and the write that records the entry. */
export function useInventoryEntry({
  client,
  business,
  items,
  authorization,
  actor,
  feedback,
  initialItemId,
  onDraftsChange,
  onSyncDraft,
}: InventoryEntryInput) {
  const [presentations, setPresentations] = useState<Presentation[]>([]),
    [presentationId, setPresentationId] = useState(""),
    [presentationName, setPresentationName] = useState("");
  const [itemId, setItemId] = useState(initialItemId ?? ""),
    [entryKind, setEntryKind] = useState<EntryKind>("purchase"),
    [packageCount, setPackageCount] = useState("1"),
    [packageContent, setPackageContent] = useState(""),
    [packageUnit, setPackageUnit] = useState<Unit>(
      () => items.find((item) => item.id === initialItemId)?.base_unit ?? "kg",
    ),
    [quantity, setQuantity] = useState(""),
    [entryUnit, setEntryUnit] = useState<Unit>("unit"),
    [amount, setAmount] = useState("");
  const { online } = feedback;

  async function selectItem(id: string) {
    setItemId(id);
    setPresentationId("");
    setPresentations([]);
    const match = items.find((item) => item.id === id);
    if (match) setPackageUnit(match.base_unit);
    if (!id || !online) return;
    const result = await client.rpc("list_business_inventory_presentations", {
      p_business_id: business.id,
      p_item_id: id,
    });
    if (result.error) {
      feedback.fail(errorText(result.error));
      return;
    }
    setPresentations(result.data as Presentation[]);
  }

  // The parent builds a new `feedback` on every render, so it cannot be an effect dependency.
  const failLoad = useEffectEvent((message: string) => feedback.fail(message));

  useEffect(() => {
    if (!initialItemId || !online) return;
    let alive = true;
    void client
      .rpc("list_business_inventory_presentations", {
        p_business_id: business.id,
        p_item_id: initialItemId,
      })
      .then((result) => {
        if (!alive) return;
        if (result.error) failLoad(errorText(result.error));
        else setPresentations(result.data as Presentation[]);
      });
    return () => {
      alive = false;
    };
  }, [business.id, client, initialItemId, online]);

  function choosePresentation(id: string) {
    setPresentationId(id);
    const selected = presentations.find((row) => row.id === id);
    if (selected) {
      setPackageContent(String(selected.package_content));
      setPackageUnit(selected.package_unit);
    }
  }

  async function savePresentation() {
    if (!itemId || !packageContent || !presentationName.trim()) return;
    await feedback.perform(
      async () => {
        const result = await client.rpc("save_business_inventory_presentation", {
          p_business_id: business.id,
          p_item_id: itemId,
          p_name: presentationName.trim(),
          p_package_content: Number(packageContent),
          p_package_unit: packageUnit,
        });
        if (result.error) throw result.error;
        feedback.confirm("Presentación guardada para reutilizar.");
        setPresentationName("");
        await selectItem(itemId);
      },
      { keepNotice: true },
    );
  }

  async function recordEntry(event: FormEvent) {
    event.preventDefault();
    if (!canWriteEntries(business, authorization, actor) || !authorization || !actor) {
      feedback.fail("Este celular no tiene permiso vigente para registrar entradas.");
      return;
    }
    const purchase = entryKind === "purchase";
    await feedback.perform(async () => {
      const product = items.find((item) => item.id === itemId);
      if (!product) throw new Error("Selecciona un artículo.");
      const draft: InventoryDraft = {
        operationId: crypto.randomUUID(),
        businessId: business.id,
        deviceId: authorization.deviceId,
        actorId: actor,
        itemId,
        movementKind: entryKind,
        quantity: purchase ? null : Number(quantity),
        unit: purchase ? null : entryUnit,
        packageCount: purchase ? Number(packageCount) : null,
        packageContent: purchase && packageContent ? Number(packageContent) : null,
        packageUnit: purchase && packageContent ? packageUnit : null,
        amount: amount || null,
        recordedAt: new Date().toISOString(),
        status: "pending",
      };
      await inventoryStorage.put(draft);
      await onDraftsChange(business.id);
      setPackageCount("1");
      setPackageContent("");
      setQuantity("");
      setAmount("");
      feedback.confirm(entryNotice(online, online ? await onSyncDraft(draft) : undefined));
    });
  }

  return {
    itemId,
    selectItem,
    entryKind,
    setEntryKind,
    presentations,
    presentationId,
    choosePresentation,
    presentationName,
    setPresentationName,
    savePresentation,
    canSavePresentation:
      online && !feedback.working && !!itemId && !!packageContent && !!presentationName.trim(),
    packageCount,
    setPackageCount,
    packageContent,
    setPackageContent,
    packageUnit,
    setPackageUnit,
    quantity,
    setQuantity,
    entryUnit,
    setEntryUnit,
    amount,
    setAmount,
    recordEntry,
  };
}

export type InventoryEntryForm = ReturnType<typeof useInventoryEntry>;
