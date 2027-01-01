import { Card, ItemCard } from "@/components/ui/card";
import { useEffect, useEffectEvent, useState } from "react";
import type { FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { LocalDeviceAuthorization } from "@/devices/local-authorization";
import type { BackendClient } from "@/business/business-types";
import { inventoryStorage, type InventoryDraft } from "./storage";
import {
  errorText,
  units,
  type Business,
  type Feedback,
  type InventoryItem,
  type Presentation,
  type Unit,
} from "./inventory-model";

type EntryKind = "purchase" | "manual_entry";
type SyncResult = { quantity_base: number | null } | null | undefined;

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

function PurchaseFields({
  presentations,
  presentationId,
  packageCount,
  packageContent,
  packageUnit,
  presentationName,
  canSavePresentation,
  onPresentation,
  onPackageCount,
  onPackageContent,
  onPackageUnit,
  onPresentationName,
  onSavePresentation,
}: {
  presentations: Presentation[];
  presentationId: string;
  packageCount: string;
  packageContent: string;
  packageUnit: Unit;
  presentationName: string;
  canSavePresentation: boolean;
  onPresentation: (id: string) => void;
  onPackageCount: (value: string) => void;
  onPackageContent: (value: string) => void;
  onPackageUnit: (unit: Unit) => void;
  onPresentationName: (value: string) => void;
  onSavePresentation: () => void;
}) {
  return (
    <>
      <Field>
        <FieldLabel htmlFor="saved-presentation">Presentación guardada</FieldLabel>
        <select
          id="saved-presentation"
          value={presentationId}
          onChange={(event) => onPresentation(event.target.value)}
        >
          <option value="">Usar datos nuevos</option>
          {presentations.map((row) => (
            <option key={row.id} value={row.id}>
              {row.name} · {row.package_content} {row.package_unit}
            </option>
          ))}
        </select>
      </Field>
      <Field>
        <FieldLabel htmlFor="package-count">Cantidad de paquetes</FieldLabel>
        <Input
          id="package-count"
          type="number"
          min="1"
          step="1"
          value={packageCount}
          onChange={(event) => onPackageCount(event.target.value)}
          required
        />
      </Field>
      <Field>
        <FieldLabel htmlFor="package-content">Contenido de cada paquete (opcional)</FieldLabel>
        <Input
          id="package-content"
          type="number"
          min="0"
          step="any"
          value={packageContent}
          onChange={(event) => onPackageContent(event.target.value)}
          placeholder="Vacío si no se conoce"
        />
      </Field>
      {packageContent && (
        <Field>
          <FieldLabel htmlFor="package-unit">Unidad del contenido</FieldLabel>
          <select
            id="package-unit"
            value={packageUnit}
            onChange={(event) => onPackageUnit(event.target.value as Unit)}
          >
            {units.map((unit) => (
              <option key={unit}>{unit}</option>
            ))}
          </select>
        </Field>
      )}
      <Field>
        <FieldLabel htmlFor="presentation-name">Guardar presentación frecuente</FieldLabel>
        <Input
          id="presentation-name"
          value={presentationName}
          onChange={(event) => onPresentationName(event.target.value)}
          maxLength={80}
          placeholder="Ej. Bolsa de 1 kg"
        />
        <Button
          type="button"
          variant="outline"
          disabled={!canSavePresentation}
          onClick={onSavePresentation}
        >
          Guardar presentación
        </Button>
      </Field>
    </>
  );
}

function ManualFields({
  quantity,
  unit,
  onQuantity,
  onUnit,
}: {
  quantity: string;
  unit: Unit;
  onQuantity: (value: string) => void;
  onUnit: (unit: Unit) => void;
}) {
  return (
    <>
      <Field>
        <FieldLabel htmlFor="manual-quantity">Cantidad recibida</FieldLabel>
        <Input
          id="manual-quantity"
          type="number"
          min="0.000001"
          step="any"
          value={quantity}
          onChange={(event) => onQuantity(event.target.value)}
          required
        />
      </Field>
      <Field>
        <FieldLabel htmlFor="entry-unit">Unidad</FieldLabel>
        <select
          id="entry-unit"
          value={unit}
          onChange={(event) => onUnit(event.target.value as Unit)}
        >
          {units.map((unit) => (
            <option key={unit}>{unit}</option>
          ))}
        </select>
      </Field>
    </>
  );
}

function entryNotice(online: boolean, result: SyncResult) {
  if (!online) return "Entrada guardada en este celular. Pendiente de sincronizar.";
  return result?.quantity_base === null
    ? "Compra guardada sin cantidad física conocida. Completa la presentación cuando tengas el dato."
    : "Entrada registrada; la cantidad se convirtió a la unidad base del artículo.";
}

export function InventoryEntry({
  client,
  business,
  items,
  authorization,
  actor,
  canRecord,
  feedback,
  initialItemId,
  onDraftsChange,
  onSyncDraft,
}: {
  client: BackendClient;
  business: Business;
  items: InventoryItem[];
  authorization: LocalDeviceAuthorization | null;
  actor: string | null;
  canRecord: boolean;
  feedback: Feedback;
  initialItemId?: string;
  onDraftsChange: (businessId: string) => Promise<void>;
  onSyncDraft: (draft: InventoryDraft) => Promise<SyncResult>;
}) {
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
  const { online, working } = feedback;

  async function selectInventoryItem(id: string) {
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
        await selectInventoryItem(itemId);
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

  return (
    <Card
      className="scroll-mt-24 focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-ring"
      id="registrar-entrada"
      tabIndex={-1}
      aria-labelledby="inventory-entry-title"
    >
      <h2 id="inventory-entry-title">Registrar compra o entrada manual</h2>
      <p>
        Una compra sin contenido por paquete no modifica el saldo. Las unidades compatibles se
        convierten a la unidad base del artículo.
      </p>
      <form onSubmit={(event) => void recordEntry(event)}>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="inventory-item">Artículo</FieldLabel>
            <select
              id="inventory-item"
              value={itemId}
              onChange={(event) => void selectInventoryItem(event.target.value)}
              required
            >
              <option value="">Selecciona un artículo</option>
              {items.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} · saldo {item.quantity_on_hand} {item.base_unit}
                </option>
              ))}
            </select>
          </Field>
          <Field>
            <FieldLabel htmlFor="entry-kind">Tipo de entrada</FieldLabel>
            <select
              id="entry-kind"
              value={entryKind}
              onChange={(event) => setEntryKind(event.target.value as EntryKind)}
            >
              <option value="purchase">Compra</option>
              <option value="manual_entry">Entrada manual</option>
            </select>
          </Field>
          {entryKind === "purchase" ? (
            <PurchaseFields
              presentations={presentations}
              presentationId={presentationId}
              packageCount={packageCount}
              packageContent={packageContent}
              packageUnit={packageUnit}
              presentationName={presentationName}
              canSavePresentation={
                online && !working && !!itemId && !!packageContent && !!presentationName.trim()
              }
              onPresentation={choosePresentation}
              onPackageCount={setPackageCount}
              onPackageContent={setPackageContent}
              onPackageUnit={setPackageUnit}
              onPresentationName={setPresentationName}
              onSavePresentation={() => void savePresentation()}
            />
          ) : (
            <ManualFields
              quantity={quantity}
              unit={entryUnit}
              onQuantity={setQuantity}
              onUnit={setEntryUnit}
            />
          )}
          <Field>
            <FieldLabel htmlFor="purchase-amount">
              Precio total de compra en unidades menores (opcional)
            </FieldLabel>
            <Input
              id="purchase-amount"
              inputMode="numeric"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              placeholder="Ej. 3500"
            />
          </Field>
          <Button type="submit" disabled={working || !canRecord}>
            Guardar entrada
          </Button>
        </FieldGroup>
      </form>
    </Card>
  );
}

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
