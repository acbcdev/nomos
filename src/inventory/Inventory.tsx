import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { createBackendClient, getSessionOrCreateAnonymous } from "@/backend/client";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { BusinessNavigation } from "@/business/BusinessNavigation";
import { getLocalActiveUser, readLocalAuthorizations } from "@/devices/local-auth";
import type { LocalDeviceAuthorization } from "@/devices/local-auth";
import { inventoryStorage, type InventoryDraft, type InventoryItemSnapshot } from "./storage";
import "../business/business.css";

const url = import.meta.env.VITE_SUPABASE_URL,
  key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const client = url && key ? createBackendClient(url, key) : null;
const units = ["mg", "g", "kg", "ml", "l", "unit"] as const;
type Unit = (typeof units)[number];
type InventoryItem = InventoryItemSnapshot;
type Product = { id: string; name: string; sale_mode: "quantity" | "amount" };
type Business = { id: string; name: string; enabled_modules: string[] };
type Presentation = { id: string; name: string; package_content: number; package_unit: Unit };
type InventoryMovement = {
  operation_id: string;
  item_id: string;
  item_name: string;
  movement_kind: string;
  quantity_base: number | null;
  purchase_amount_minor_units: string | null;
  operational_day: string;
  created_at: string;
};
type DeviceAllocation = {
  item_id: string;
  item_name: string;
  product_id: string | null;
  device_id: string;
  device_name: string;
  assigned_quantity: number;
  used_quantity: number;
  reserved_quantity: number;
  available_quantity: number;
};
type InventoryRecipe = {
  id: string;
  version: number;
  name: string;
  yield_quantity: number | null;
  yield_unit: string | null;
  ingredients: unknown;
};
type ProductRecipeLink = {
  product_id: string;
  recipe_id: string;
  recipe_name: string;
  recipe_version: number;
};
type ExpenseOption = { operation_id: string; description: string; amount_minor_units: string };
type ExpenseInventoryLink = {
  expense_operation_id: string;
  expense_description: string;
  amount_minor_units: string;
  inventory_operation_id: string;
  item_name: string;
  quantity_base: number | null;
  linked_at: string;
};
type InventoryAdjustment = {
  operation_id: string;
  item_id: string;
  item_name: string;
  device_id: string;
  kind: string;
  quantity: number;
  reason: string;
  returned_item_id: string | null;
  created_at: string;
};
type ReturnableItem = {
  item_id: string;
  item_name: string;
  product_id: string;
  delivered_quantity: number;
  returned_quantity: number;
};
function deviceId() {
  let id = localStorage.getItem("nomos-sync-device-id");
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem("nomos-sync-device-id", id);
  }
  return id;
}
function errorText(error: unknown) {
  return error instanceof Error
    ? error.message
    : error && typeof error === "object" && "message" in error && typeof error.message === "string"
      ? error.message
      : "No se pudo completar la operación.";
}

export function Inventory() {
  const [session, setSession] = useState<Session | null>(null),
    [business, setBusiness] = useState<Business | null>(null),
    [authorization, setAuthorization] = useState<LocalDeviceAuthorization | null>(null),
    [actor, setActor] = useState<string | null>(null);
  const [items, setItems] = useState<InventoryItem[]>([]),
    [products, setProducts] = useState<Product[]>([]),
    [itemKind, setItemKind] = useState<"ingredient" | "product">("ingredient"),
    [name, setName] = useState(""),
    [baseUnit, setBaseUnit] = useState<Unit>("g");
  const [presentations, setPresentations] = useState<Presentation[]>([]),
    [presentationId, setPresentationId] = useState(""),
    [presentationName, setPresentationName] = useState("");
  const [movements, setMovements] = useState<InventoryMovement[]>([]),
    [expenses, setExpenses] = useState<ExpenseOption[]>([]),
    [links, setLinks] = useState<ExpenseInventoryLink[]>([]),
    [expenseToLink, setExpenseToLink] = useState(""),
    [movementToLink, setMovementToLink] = useState("");
  const [allocations, setAllocations] = useState<DeviceAllocation[]>([]),
    [allocationValues, setAllocationValues] = useState<Record<string, Record<string, string>>>({});
  const [adjustments, setAdjustments] = useState<InventoryAdjustment[]>([]),
    [returnableItems, setReturnableItems] = useState<ReturnableItem[]>([]),
    [adjustmentItemId, setAdjustmentItemId] = useState(""),
    [adjustmentKind, setAdjustmentKind] = useState<"loss" | "return" | "surplus">("loss"),
    [adjustmentQuantity, setAdjustmentQuantity] = useState(""),
    [adjustmentReason, setAdjustmentReason] = useState(""),
    [returnedItemId, setReturnedItemId] = useState(""),
    [reactivationCounts, setReactivationCounts] = useState<Record<string, string>>({});
  const [inventoryRecipes, setInventoryRecipes] = useState<InventoryRecipe[]>([]),
    [productRecipeLinks, setProductRecipeLinks] = useState<ProductRecipeLink[]>([]),
    [recipeSelections, setRecipeSelections] = useState<Record<string, string>>({});
  const [drafts, setDrafts] = useState<InventoryDraft[]>([]),
    [online, setOnline] = useState(navigator.onLine);
  const [itemId, setItemId] = useState(""),
    [entryKind, setEntryKind] = useState<"purchase" | "manual_entry">("purchase"),
    [packageCount, setPackageCount] = useState("1"),
    [packageContent, setPackageContent] = useState(""),
    [packageUnit, setPackageUnit] = useState<Unit>("kg"),
    [quantity, setQuantity] = useState(""),
    [entryUnit, setEntryUnit] = useState<Unit>("unit"),
    [amount, setAmount] = useState("");
  const [working, setWorking] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  async function load() {
    if (!client) return;
    const session = await getSessionOrCreateAnonymous(client);
    setSession(session);
    if (!session) return;
    const authorizations = await readLocalAuthorizations();
    if (!navigator.onLine) {
      const local = authorizations.find(
        (entry) =>
          entry.authorizedUsers.some((person) => person.id === session.user.id) &&
          entry.status === "authorized",
      );
      if (!local) return;
      const actorId = getLocalActiveUser(local.businessId);
      setAuthorization(local);
      setActor(actorId);
      setBusiness(local.snapshot.business as Business);
      setItems((await inventoryStorage.read(local.businessId))?.items ?? []);
      setDrafts(await inventoryStorage.list(local.businessId));
      return;
    }
    const membership = await client
      .from("business_members")
      .select("business_id,permissions")
      .eq("user_id", session.user.id)
      .limit(1)
      .single();
    if (membership.error) throw membership.error;
    const local =
      authorizations.find(
        (entry) =>
          entry.businessId === membership.data.business_id && entry.deviceId === deviceId(),
      ) ?? null;
    setAuthorization(local);
    setActor(getLocalActiveUser(membership.data.business_id));
    const profile = await client
      .from("test_businesses")
      .select("id,name,enabled_modules")
      .eq("id", membership.data.business_id)
      .single();
    if (profile.error) throw profile.error;
    setBusiness(profile.data);
    if ((membership.data.permissions as Record<string, boolean>)["inventory.write"]) {
      const inventory = await client.rpc("list_business_inventory_items", {
        p_business_id: profile.data.id,
      });
      if (inventory.error) throw inventory.error;
      setItems(inventory.data as InventoryItem[]);
      if (!profile.data.enabled_modules.includes("inventario")) {
        setProducts([]);
        setAllocations([]);
        setMovements([]);
        setDrafts(await inventoryStorage.list(profile.data.id));
        return;
      }
      const [
        catalog,
        movementRows,
        allocationRows,
        recipeRows,
        recipeLinks,
        adjustmentRows,
        returnRows,
      ] = await Promise.all([
        client
          .from("business_products")
          .select("id,name,sale_mode")
          .eq("business_id", profile.data.id)
          .eq("active", true)
          .order("name"),
        client.rpc("list_business_inventory_movements", { p_business_id: profile.data.id }),
        client.rpc("list_business_inventory_device_allocations", {
          p_business_id: profile.data.id,
        }),
        client.rpc("list_business_recipes_for_inventory", { p_business_id: profile.data.id }),
        client.rpc("list_business_product_recipe_links", { p_business_id: profile.data.id }),
        client.rpc("list_business_inventory_adjustments", { p_business_id: profile.data.id }),
        client.rpc("list_business_inventory_returnable_items", { p_business_id: profile.data.id }),
      ]);
      if (catalog.error) throw catalog.error;
      if (movementRows.error) throw movementRows.error;
      if (allocationRows.error) throw allocationRows.error;
      if (recipeRows.error) throw recipeRows.error;
      if (recipeLinks.error) throw recipeLinks.error;
      if (adjustmentRows.error) throw adjustmentRows.error;
      if (returnRows.error) throw returnRows.error;
      const currentItems = inventory.data as InventoryItem[],
        currentAllocations = allocationRows.data as DeviceAllocation[],
        currentLinks = recipeLinks.data as ProductRecipeLink[];
      setProducts(catalog.data as Product[]);
      setMovements(movementRows.data as InventoryMovement[]);
      setAllocations(currentAllocations);
      setAdjustments(adjustmentRows.data as InventoryAdjustment[]);
      setReturnableItems(returnRows.data as ReturnableItem[]);
      setAllocationValues(
        Object.fromEntries(
          currentAllocations.map((row) => [
            row.item_id,
            {
              ...(allocationValues[row.item_id] ?? {}),
              [row.device_id]: String(row.assigned_quantity),
            },
          ]),
        ),
      );
      setInventoryRecipes(recipeRows.data as InventoryRecipe[]);
      setProductRecipeLinks(currentLinks);
      setRecipeSelections((current) =>
        Object.fromEntries(
          catalog.data
            .filter((product) => product.sale_mode === "quantity")
            .map((product) => [
              product.id,
              current[product.id] ??
                currentLinks.find((link) => link.product_id === product.id)?.recipe_id ??
                "",
            ]),
        ),
      );
      await inventoryStorage.save({ businessId: profile.data.id, items: currentItems });
      setDrafts(await inventoryStorage.list(profile.data.id));
      if (
        profile.data.enabled_modules.includes("gastos") &&
        (membership.data.permissions as Record<string, boolean>)["expenses.write"]
      ) {
        const [expenseRows, linkRows] = await Promise.all([
          client.rpc("list_business_expenses", { p_business_id: profile.data.id }),
          client.rpc("list_business_expense_inventory_links", { p_business_id: profile.data.id }),
        ]);
        if (expenseRows.error) throw expenseRows.error;
        if (linkRows.error) throw linkRows.error;
        setExpenses(expenseRows.data as ExpenseOption[]);
        setLinks(linkRows.data as ExpenseInventoryLink[]);
      } else {
        setExpenses([]);
        setLinks([]);
      }
    } else {
      setItems([]);
      setProducts([]);
    }
  }
  useEffect(() => {
    void load().catch((cause) => setError(errorText(cause)));
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  async function createItem(event: FormEvent) {
    event.preventDefault();
    if (!client || !business) return;
    setWorking(true);
    setError("");
    setNotice("");
    try {
      const product = products.find((entry) => entry.id === name);
      const result = await client.rpc("create_business_inventory_item", {
        p_business_id: business.id,
        p_name: itemKind === "product" ? (product?.name ?? "") : name.trim(),
        p_item_kind: itemKind,
        p_base_unit: itemKind === "product" ? "unit" : baseUnit,
        p_product_id: product?.id ?? null,
      });
      if (result.error) throw result.error;
      setName("");
      setNotice(
        "Artículo incorporado a Inventario. Su catálogo sigue sin control de existencias hasta configurarlo aquí.",
      );
      await load();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setWorking(false);
    }
  }
  async function saveAllocations(itemId: string, equal = false) {
    if (!client || !business || !online) return;
    setWorking(true);
    setError("");
    setNotice("");
    try {
      const result = equal
        ? await client.rpc("allocate_business_inventory_equally", {
            p_business_id: business.id,
            p_item_id: itemId,
          })
        : await client.rpc("set_business_inventory_device_allocations", {
            p_business_id: business.id,
            p_item_id: itemId,
            p_allocations: allocations
              .filter((row) => row.item_id === itemId)
              .map((row) => ({
                device_id: row.device_id,
                quantity:
                  allocationValues[itemId]?.[row.device_id] ?? String(row.assigned_quantity),
              })),
          });
      if (result.error) throw result.error;
      setNotice(
        equal
          ? "Cupo repartido por partes iguales entre los celulares autorizados."
          : "Cupos guardados. Los celulares deben sincronizar antes de otro cambio.",
      );
      await load();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setWorking(false);
    }
  }
  async function saveProductRecipe(productId: string) {
    if (!client || !business || !online) return;
    setWorking(true);
    setError("");
    setNotice("");
    try {
      const result = await client.rpc("save_business_product_recipe_link", {
        p_business_id: business.id,
        p_product_id: productId,
        p_recipe_id: recipeSelections[productId] || null,
      });
      if (result.error) throw result.error;
      setNotice(
        "Vínculo de receta guardado. Los próximos pedidos conservarán esta versión al sincronizarse.",
      );
      await load();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setWorking(false);
    }
  }
  async function recordEntry(event: FormEvent) {
    event.preventDefault();
    if (
      !client ||
      !business?.enabled_modules.includes("inventario") ||
      !authorization ||
      !actor ||
      authorization.status !== "authorized" ||
      authorization.expiresAt <= Date.now() ||
      !authorization.authorizedUsers.find((person) => person.id === actor)?.permissions[
        "inventory.write"
      ]
    ) {
      setError("Este celular no tiene permiso vigente para registrar entradas.");
      return;
    }
    setWorking(true);
    setError("");
    setNotice("");
    try {
      const product = items.find((item) => item.id === itemId);
      if (!product) throw new Error("Selecciona un artículo.");
      const draft: InventoryDraft = {
        operationId: crypto.randomUUID(),
        businessId: business.id,
        deviceId: authorization.deviceId,
        actorId: actor,
        itemId,
        movementKind: entryKind,
        quantity: entryKind === "manual_entry" ? Number(quantity) : null,
        unit: entryKind === "manual_entry" ? entryUnit : null,
        packageCount: entryKind === "purchase" ? Number(packageCount) : null,
        packageContent: entryKind === "purchase" && packageContent ? Number(packageContent) : null,
        packageUnit: entryKind === "purchase" && packageContent ? packageUnit : null,
        amount: amount || null,
        recordedAt: new Date().toISOString(),
        status: "pending",
      };
      await inventoryStorage.put(draft);
      setDrafts(await inventoryStorage.list(business.id));
      setPackageCount("1");
      setPackageContent("");
      setQuantity("");
      setAmount("");
      if (online) {
        const result = await syncDraft(draft);
        setNotice(
          result?.quantity_base === null
            ? "Compra guardada sin cantidad física conocida. Completa la presentación cuando tengas el dato."
            : "Entrada registrada; la cantidad se convirtió a la unidad base del artículo.",
        );
      } else setNotice("Entrada guardada en este celular. Pendiente de sincronizar.");
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setWorking(false);
    }
  }
  async function syncDraft(draft: InventoryDraft) {
    if (!client) throw new Error("Backend no configurado.");
    const result = await client.rpc("record_business_inventory_entry", {
      p_operation_id: draft.operationId,
      p_business_id: draft.businessId,
      p_device_id: draft.deviceId,
      p_actor_id: draft.actorId,
      p_item_id: draft.itemId,
      p_movement_kind: draft.movementKind,
      p_quantity: draft.quantity,
      p_unit: draft.unit,
      p_package_count: draft.packageCount,
      p_package_content: draft.packageContent,
      p_package_unit: draft.packageUnit,
      p_amount: draft.amount,
      p_recorded_at: draft.recordedAt,
    });
    if (result.error) throw result.error;
    await inventoryStorage.put({ ...draft, status: "sent" });
    if (business) setDrafts(await inventoryStorage.list(business.id));
    await load();
    return result.data;
  }
  async function syncPending() {
    if (!business) return;
    setWorking(true);
    setError("");
    setNotice("");
    try {
      let incomplete = false;
      for (const draft of await inventoryStorage.pending(business.id)) {
        const result = await syncDraft(draft);
        incomplete =
          incomplete || (draft.movementKind === "purchase" && result?.quantity_base === null);
      }
      setNotice(
        incomplete
          ? "Sincronización manual terminada. Hay compras sin contenido conocido; no se inventó cantidad ni costo unitario."
          : "Sincronización manual terminada.",
      );
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setWorking(false);
    }
  }
  async function selectInventoryItem(id: string) {
    setItemId(id);
    setPresentationId("");
    setPresentations([]);
    if (!client || !business || !id || !online) return;
    const result = await client.rpc("list_business_inventory_presentations", {
      p_business_id: business.id,
      p_item_id: id,
    });
    if (result.error) {
      setError(errorText(result.error));
      return;
    }
    setPresentations(result.data as Presentation[]);
  }
  async function savePresentation() {
    if (!client || !business || !itemId || !packageContent || !presentationName.trim()) return;
    setWorking(true);
    setError("");
    try {
      const result = await client.rpc("save_business_inventory_presentation", {
        p_business_id: business.id,
        p_item_id: itemId,
        p_name: presentationName.trim(),
        p_package_content: Number(packageContent),
        p_package_unit: packageUnit,
      });
      if (result.error) throw result.error;
      setNotice("Presentación guardada para reutilizar.");
      setPresentationName("");
      await selectInventoryItem(itemId);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setWorking(false);
    }
  }
  async function recordAdjustment(event: FormEvent) {
    event.preventDefault();
    if (!client || !business || !authorization || !actor || !adjustmentItemId) return;
    setWorking(true);
    setError("");
    setNotice("");
    try {
      const result = await client.rpc("record_business_inventory_adjustment", {
        p_operation_id: crypto.randomUUID(),
        p_business_id: business.id,
        p_device_id: authorization.deviceId,
        p_actor_id: actor,
        p_item_id: adjustmentItemId,
        p_kind: adjustmentKind,
        p_quantity: Number(adjustmentQuantity),
        p_reason: adjustmentReason.trim(),
        p_returned_item_id: adjustmentKind === "return" ? returnedItemId : null,
      });
      if (result.error) throw result.error;
      setAdjustmentQuantity("");
      setAdjustmentReason("");
      setNotice(
        adjustmentKind === "loss"
          ? "Merma registrada. Las reservas y ventas no se cambiaron."
          : adjustmentKind === "return"
            ? "Devolución física registrada. No se generó un reembolso ni se repusieron ingredientes."
            : "Sobrante físico conciliado con el cupo de este celular y las existencias.",
      );
      await load();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setWorking(false);
    }
  }
  async function saveReactivationCounts(event: FormEvent) {
    event.preventDefault();
    if (!client || !business) return;
    setWorking(true);
    setError("");
    setNotice("");
    try {
      for (const item of items) {
        const value = reactivationCounts[item.id];
        if (
          value === undefined ||
          value.trim() === "" ||
          !Number.isFinite(Number(value)) ||
          Number(value) < 0
        )
          throw new Error(`Escribe el conteo físico de ${item.name}.`);
        const result = await client.rpc("record_business_inventory_reactivation_count", {
          p_business_id: business.id,
          p_item_id: item.id,
          p_quantity: Number(value),
        });
        if (result.error) throw result.error;
      }
      setNotice(
        "Conteos físicos guardados. Activa Inventario en Configuración; no se descontarán ventas del período desactivado.",
      );
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setWorking(false);
    }
  }
  async function linkExpenseAndInventory() {
    if (!client || !business || !expenseToLink || !movementToLink) return;
    setWorking(true);
    setError("");
    setNotice("");
    try {
      const result = await client.rpc("link_business_expense_inventory", {
        p_business_id: business.id,
        p_expense_operation_id: expenseToLink,
        p_inventory_operation_id: movementToLink,
      });
      if (result.error) throw result.error;
      setNotice("Gasto y entrada vinculados; ningún registro ni movimiento de caja se duplicó.");
      setMovementToLink("");
      setExpenseToLink("");
      await load();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setWorking(false);
    }
  }
  if (!client)
    return (
      <main className="business-page">
        <h1>Inventario</h1>
        <p>Configura el backend local para continuar.</p>
      </main>
    );
  return (
    <main className="business-page">
      <header className="business-header">
        <div>
          <p className="eyebrow">EXISTENCIAS Y COMPRAS</p>
          <h1>{business?.name ?? "Inventario"}</h1>
          <p>
            Las unidades compatibles se convierten sin inferir contenido de paquetes. ·{" "}
            {online ? "Conectado" : "Sin conexión · cambios locales"}
          </p>
        </div>
        <BusinessNavigation
          business={business}
          permissions={
            authorization?.authorizedUsers.find((person) => person.id === actor)?.permissions
          }
          active="inventario"
        />
      </header>
      {!session ? (
        <p>
          Inicia sesión en <a href="/configuracion">Configuración</a>.
        </p>
      ) : !business?.enabled_modules.includes("inventario") ? (
        <>
          <p>Inventario está desactivado. Su historial se conserva.</p>
          {items.length > 0 && (
            <section className="business-card">
              <h2>Conteo físico para reactivar</h2>
              <p>
                Cuenta lo que existe hoy. Al activar Inventario, esos conteos fijarán el saldo
                inicial; las ventas anteriores no se descontarán otra vez.
              </p>
              <form onSubmit={(event) => void saveReactivationCounts(event)}>
                <FieldGroup>
                  {items
                    .filter((item) => item.active)
                    .map((item) => (
                      <Field key={item.id}>
                        <FieldLabel htmlFor={`reactivation-count-${item.id}`}>
                          {item.name} · saldo histórico {item.quantity_on_hand} {item.base_unit}
                        </FieldLabel>
                        <Input
                          id={`reactivation-count-${item.id}`}
                          type="number"
                          min="0"
                          step={item.base_unit === "unit" ? "1" : "0.000001"}
                          value={reactivationCounts[item.id] ?? ""}
                          onChange={(event) =>
                            setReactivationCounts((current) => ({
                              ...current,
                              [item.id]: event.target.value,
                            }))
                          }
                          required
                        />
                      </Field>
                    ))}
                  <Button type="submit" disabled={working || !online}>
                    Guardar conteos físicos
                  </Button>
                </FieldGroup>
              </form>
            </section>
          )}
        </>
      ) : (
        <>
          {drafts.some((draft) => draft.status === "pending") && (
            <section className="business-card">
              <h2>Entradas pendientes</h2>
              {drafts
                .filter((draft) => draft.status === "pending")
                .map((draft) => (
                  <article className="member-card" key={draft.operationId}>
                    <strong>
                      {items.find((item) => item.id === draft.itemId)?.name ?? "Artículo guardado"}
                    </strong>
                    <p>
                      {draft.movementKind === "purchase"
                        ? `${draft.packageCount} paquete(s)${draft.packageContent ? ` · ${draft.packageContent} ${draft.packageUnit} cada uno` : ""}`
                        : `${draft.quantity} ${draft.unit}`}{" "}
                      · Pendiente de sincronizar
                    </p>
                  </article>
                ))}
              <Button
                type="button"
                disabled={working || !online}
                onClick={() => void syncPending()}
              >
                Sincronizar ahora
              </Button>
            </section>
          )}
          <section className="business-card">
            <h2>Catálogo con control de existencias</h2>
            <p>
              El catálogo de ventas no pasa a ser controlado por crear un producto. Selecciona qué
              artículos quieres controlar.
            </p>
            <form onSubmit={(event) => void createItem(event)}>
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="inventory-kind">Tipo</FieldLabel>
                  <select
                    id="inventory-kind"
                    value={itemKind}
                    onChange={(event) => {
                      setItemKind(event.target.value as "ingredient" | "product");
                      setName("");
                      if (event.target.value === "product") setBaseUnit("unit");
                    }}
                  >
                    <option value="ingredient">Ingrediente</option>
                    <option value="product">Producto terminado existente</option>
                  </select>
                </Field>
                {itemKind === "ingredient" ? (
                  <Field>
                    <FieldLabel htmlFor="inventory-name">Nombre del ingrediente</FieldLabel>
                    <Input
                      id="inventory-name"
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      maxLength={120}
                      required
                    />
                  </Field>
                ) : (
                  <Field>
                    <FieldLabel htmlFor="inventory-name">Producto terminado</FieldLabel>
                    <select
                      id="inventory-name"
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      required
                    >
                      <option value="">Selecciona del catálogo</option>
                      {products.map((product) => (
                        <option key={product.id} value={product.id}>
                          {product.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                )}
                {itemKind === "ingredient" && (
                  <Field>
                    <FieldLabel htmlFor="inventory-base-unit">Unidad base</FieldLabel>
                    <select
                      id="inventory-base-unit"
                      value={baseUnit}
                      onChange={(event) => setBaseUnit(event.target.value as Unit)}
                    >
                      {units.map((unit) => (
                        <option key={unit}>{unit}</option>
                      ))}
                    </select>
                  </Field>
                )}
                {itemKind === "product" && (
                  <p className="small-note">
                    Las existencias controladas se cuentan en unidades. Los productos vendidos por
                    importe permanecen sin control.
                  </p>
                )}
                <Button type="submit" disabled={working}>
                  Añadir a Inventario
                </Button>
              </FieldGroup>
            </form>
          </section>
          {products.some((product) => product.sale_mode === "quantity") && (
            <section className="business-card">
              <h2>Recetas para productos preparados</h2>
              <p>
                Vincula una receta guardada con un producto vendido por cantidad. La receta debe
                tener un rendimiento en unidades e ingredientes vinculados con equivalencias
                compatibles; los precios son opcionales.
              </p>
              {products
                .filter((product) => product.sale_mode === "quantity")
                .map((product) => {
                  const link = productRecipeLinks.find((entry) => entry.product_id === product.id);
                  return (
                    <article className="member-card" key={product.id}>
                      <strong>
                        {product.name}
                        {link
                          ? ` · ${link.recipe_name} v${link.recipe_version}`
                          : " · sin receta vinculada"}
                      </strong>
                      <Field>
                        <FieldLabel htmlFor={`recipe-link-${product.id}`}>
                          Receta para {product.name}
                        </FieldLabel>
                        <select
                          id={`recipe-link-${product.id}`}
                          value={recipeSelections[product.id] ?? link?.recipe_id ?? ""}
                          onChange={(event) =>
                            setRecipeSelections((current) => ({
                              ...current,
                              [product.id]: event.target.value,
                            }))
                          }
                        >
                          <option value="">Sin consumo de receta</option>
                          {inventoryRecipes
                            .filter(
                              (recipe) =>
                                recipe.yield_quantity !== null && recipe.yield_unit === "unit",
                            )
                            .map((recipe) => (
                              <option key={recipe.id} value={recipe.id}>
                                {recipe.name} · {recipe.yield_quantity} unit · v{recipe.version}
                              </option>
                            ))}
                        </select>
                      </Field>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={working || !online}
                        onClick={() => void saveProductRecipe(product.id)}
                      >
                        Guardar vínculo
                      </Button>
                    </article>
                  );
                })}
            </section>
          )}
          {items.some(
            (item) => item.item_kind === "product" || item.item_kind === "ingredient",
          ) && (
            <section className="business-card">
              <h2>Cupos por celular</h2>
              <p>
                El cupo se asigna conectado y queda fijo mientras haya cambios sin sincronizar. Las
                ventas pendientes reservan; las entregas consumen.
              </p>
              {items
                .filter((item) => item.item_kind === "product" || item.item_kind === "ingredient")
                .map((item) => {
                  const rows = allocations.filter((row) => row.item_id === item.id);
                  return (
                    <article className="member-card" key={item.id}>
                      <strong>
                        {item.name} · saldo físico {item.quantity_on_hand} {item.base_unit}
                      </strong>
                      {rows.length ? (
                        <>
                          <FieldGroup>
                            {rows.map((row) => (
                              <Field key={row.device_id}>
                                <FieldLabel htmlFor={`allocation-${item.id}-${row.device_id}`}>
                                  {row.device_name} · usadas {row.used_quantity}, reservadas{" "}
                                  {row.reserved_quantity}, disponibles {row.available_quantity}
                                </FieldLabel>
                                <Input
                                  id={`allocation-${item.id}-${row.device_id}`}
                                  type="number"
                                  min={row.used_quantity + row.reserved_quantity}
                                  step={item.base_unit === "unit" ? "1" : "0.000001"}
                                  value={
                                    allocationValues[item.id]?.[row.device_id] ??
                                    String(row.assigned_quantity)
                                  }
                                  onChange={(event) =>
                                    setAllocationValues((current) => ({
                                      ...current,
                                      [item.id]: {
                                        ...(current[item.id] ?? {}),
                                        [row.device_id]: event.target.value,
                                      },
                                    }))
                                  }
                                />
                              </Field>
                            ))}
                          </FieldGroup>
                          <div className="sales-actions">
                            <Button
                              type="button"
                              variant="outline"
                              disabled={working || !online}
                              onClick={() => void saveAllocations(item.id, true)}
                            >
                              Repartir por partes iguales
                            </Button>
                            <Button
                              type="button"
                              disabled={working || !online}
                              onClick={() => void saveAllocations(item.id)}
                            >
                              Guardar cupos
                            </Button>
                          </div>
                        </>
                      ) : (
                        <p>No hay celulares autorizados para asignar cupos.</p>
                      )}
                    </article>
                  );
                })}
            </section>
          )}
          {authorization?.authorizedUsers.find((person) => person.id === actor)?.permissions[
            "inventory.adjust"
          ] && (
            <section className="business-card">
              <h2>Mermas, sobrantes y devoluciones físicas</h2>
              <p>
                Registra cada diferencia física con su motivo. Las mermas descuentan cupo
                disponible; los sobrantes aumentan existencias y el cupo de este celular; las
                devoluciones reponen solo productos entregados.
              </p>
              <form onSubmit={(event) => void recordAdjustment(event)}>
                <FieldGroup>
                  <Field>
                    <FieldLabel htmlFor="adjustment-kind">Tipo de ajuste</FieldLabel>
                    <select
                      id="adjustment-kind"
                      value={adjustmentKind}
                      onChange={(event) =>
                        setAdjustmentKind(event.target.value as "loss" | "return" | "surplus")
                      }
                    >
                      <option value="loss">Merma</option>
                      <option value="surplus">Sobrante físico contado</option>
                      <option value="return">Devolución física de producto terminado</option>
                    </select>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="adjustment-item">Artículo</FieldLabel>
                    <select
                      id="adjustment-item"
                      value={adjustmentItemId}
                      onChange={(event) => setAdjustmentItemId(event.target.value)}
                      required
                    >
                      <option value="">Selecciona un artículo</option>
                      {items
                        .filter(
                          (item) => adjustmentKind !== "return" || item.item_kind === "product",
                        )
                        .map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.name} · {item.base_unit}
                          </option>
                        ))}
                    </select>
                  </Field>
                  {adjustmentKind === "return" && (
                    <Field>
                      <FieldLabel htmlFor="returned-sale-item">
                        Producto entregado que volvió físicamente
                      </FieldLabel>
                      <select
                        id="returned-sale-item"
                        value={returnedItemId}
                        onChange={(event) => setReturnedItemId(event.target.value)}
                        required
                      >
                        <option value="">Selecciona la venta</option>
                        {returnableItems
                          .filter(
                            (row) =>
                              row.product_id ===
                              items.find((item) => item.id === adjustmentItemId)?.product_id,
                          )
                          .map((row) => (
                            <option key={row.item_id} value={row.item_id}>
                              {row.item_name} · {row.delivered_quantity - row.returned_quantity} sin
                              reponer
                            </option>
                          ))}
                      </select>
                    </Field>
                  )}
                  <Field>
                    <FieldLabel htmlFor="adjustment-quantity">
                      Cantidad
                      {adjustmentItemId
                        ? ` (${items.find((item) => item.id === adjustmentItemId)?.base_unit})`
                        : ""}
                    </FieldLabel>
                    <Input
                      id="adjustment-quantity"
                      type="number"
                      min="0.000001"
                      step="any"
                      value={adjustmentQuantity}
                      onChange={(event) => setAdjustmentQuantity(event.target.value)}
                      required
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="adjustment-reason">Motivo</FieldLabel>
                    <Input
                      id="adjustment-reason"
                      value={adjustmentReason}
                      onChange={(event) => setAdjustmentReason(event.target.value)}
                      maxLength={500}
                      minLength={3}
                      required
                    />
                  </Field>
                  <Button type="submit" disabled={working || !online || !authorization || !actor}>
                    Registrar ajuste
                  </Button>
                </FieldGroup>
              </form>
              {adjustments.map((adjustment) => (
                <article className="member-card" key={adjustment.operation_id}>
                  <strong>
                    {adjustment.kind === "loss"
                      ? "Merma"
                      : adjustment.kind === "return"
                        ? "Devolución física"
                        : "Sobrante físico"}{" "}
                    · {adjustment.item_name} · {adjustment.quantity}
                  </strong>
                  <p>
                    {adjustment.reason} · {new Date(adjustment.created_at).toLocaleString()}
                  </p>
                </article>
              ))}
            </section>
          )}
          <section className="business-card">
            <h2>Registrar compra o entrada manual</h2>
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
                    onChange={(event) =>
                      setEntryKind(event.target.value as "purchase" | "manual_entry")
                    }
                  >
                    <option value="purchase">Compra</option>
                    <option value="manual_entry">Entrada manual</option>
                  </select>
                </Field>
                {entryKind === "purchase" ? (
                  <>
                    <Field>
                      <FieldLabel htmlFor="saved-presentation">Presentación guardada</FieldLabel>
                      <select
                        id="saved-presentation"
                        value={presentationId}
                        onChange={(event) => {
                          const id = event.target.value;
                          setPresentationId(id);
                          const selected = presentations.find((row) => row.id === id);
                          if (selected) {
                            setPackageContent(String(selected.package_content));
                            setPackageUnit(selected.package_unit);
                          }
                        }}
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
                        onChange={(event) => setPackageCount(event.target.value)}
                        required
                      />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="package-content">
                        Contenido de cada paquete (opcional)
                      </FieldLabel>
                      <Input
                        id="package-content"
                        type="number"
                        min="0"
                        step="any"
                        value={packageContent}
                        onChange={(event) => setPackageContent(event.target.value)}
                        placeholder="Vacío si no se conoce"
                      />
                    </Field>
                    {packageContent && (
                      <Field>
                        <FieldLabel htmlFor="package-unit">Unidad del contenido</FieldLabel>
                        <select
                          id="package-unit"
                          value={packageUnit}
                          onChange={(event) => setPackageUnit(event.target.value as Unit)}
                        >
                          {units.map((unit) => (
                            <option key={unit}>{unit}</option>
                          ))}
                        </select>
                      </Field>
                    )}
                    <Field>
                      <FieldLabel htmlFor="presentation-name">
                        Guardar presentación frecuente
                      </FieldLabel>
                      <Input
                        id="presentation-name"
                        value={presentationName}
                        onChange={(event) => setPresentationName(event.target.value)}
                        maxLength={80}
                        placeholder="Ej. Bolsa de 1 kg"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        disabled={
                          !online ||
                          working ||
                          !itemId ||
                          !packageContent ||
                          !presentationName.trim()
                        }
                        onClick={() => void savePresentation()}
                      >
                        Guardar presentación
                      </Button>
                    </Field>
                  </>
                ) : (
                  <>
                    <Field>
                      <FieldLabel htmlFor="manual-quantity">Cantidad recibida</FieldLabel>
                      <Input
                        id="manual-quantity"
                        type="number"
                        min="0.000001"
                        step="any"
                        value={quantity}
                        onChange={(event) => setQuantity(event.target.value)}
                        required
                      />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="entry-unit">Unidad</FieldLabel>
                      <select
                        id="entry-unit"
                        value={entryUnit}
                        onChange={(event) => setEntryUnit(event.target.value as Unit)}
                      >
                        {units.map((unit) => (
                          <option key={unit}>{unit}</option>
                        ))}
                      </select>
                    </Field>
                  </>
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
                <Button type="submit" disabled={working || !authorization || !actor}>
                  Guardar entrada
                </Button>
              </FieldGroup>
            </form>
            {error && <p role="alert">{error}</p>}
            {notice && <p role="status">{notice}</p>}
          </section>
          {business.enabled_modules.includes("gastos") && expenses.length > 0 && (
            <section className="business-card">
              <h2>Vincular compra y gasto</h2>
              <p>
                Vincula registros existentes. El enlace no vuelve a registrar gasto, existencias ni
                salida de caja.
              </p>
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="link-expense">Gasto</FieldLabel>
                  <select
                    id="link-expense"
                    value={expenseToLink}
                    onChange={(event) => setExpenseToLink(event.target.value)}
                  >
                    <option value="">Selecciona un gasto sin vínculo</option>
                    {expenses
                      .filter(
                        (expense) =>
                          !links.some((link) => link.expense_operation_id === expense.operation_id),
                      )
                      .map((expense) => (
                        <option key={expense.operation_id} value={expense.operation_id}>
                          {expense.description} · {expense.amount_minor_units}
                        </option>
                      ))}
                  </select>
                </Field>
                <Field>
                  <FieldLabel htmlFor="link-inventory">Entrada de Inventario</FieldLabel>
                  <select
                    id="link-inventory"
                    value={movementToLink}
                    onChange={(event) => setMovementToLink(event.target.value)}
                  >
                    <option value="">Selecciona una entrada sin vínculo</option>
                    {movements
                      .filter(
                        (movement) =>
                          !links.some(
                            (link) => link.inventory_operation_id === movement.operation_id,
                          ),
                      )
                      .map((movement) => (
                        <option key={movement.operation_id} value={movement.operation_id}>
                          {movement.item_name} · {movement.quantity_base ?? "cantidad desconocida"}{" "}
                          · {movement.operational_day}
                        </option>
                      ))}
                  </select>
                </Field>
                <Button
                  type="button"
                  disabled={working || !expenseToLink || !movementToLink}
                  onClick={() => void linkExpenseAndInventory()}
                >
                  Vincular registros existentes
                </Button>
              </FieldGroup>
              {links.map((link) => (
                <article className="member-card" key={link.expense_operation_id}>
                  <strong>
                    {link.expense_description} ↔ {link.item_name}
                  </strong>
                  <p>
                    {link.amount_minor_units} · {link.quantity_base ?? "cantidad desconocida"} ·
                    vínculo idempotente
                  </p>
                </article>
              ))}
            </section>
          )}
          <section className="business-card">
            <h2>Existencias</h2>
            {items.length ? (
              items.map((item) => (
                <article className="member-card" key={item.id}>
                  <strong>{item.name}</strong>
                  <p>
                    {item.item_kind === "ingredient" ? "Ingrediente" : "Producto terminado"} ·{" "}
                    {item.quantity_on_hand} {item.base_unit}
                  </p>
                </article>
              ))
            ) : (
              <p>Aún no hay artículos controlados.</p>
            )}
          </section>
        </>
      )}
    </main>
  );
}
