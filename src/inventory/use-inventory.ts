import { useCallback, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { createBackendClient, getSessionOrCreateAnonymous } from "@/backend/client";
import { getLocalActiveUser, readLocalAuthorizations } from "@/devices/local-authorization";
import type { LocalDeviceAuthorization } from "@/devices/local-authorization";
import { inventoryStorage, type InventoryDraft } from "./storage";
import {
  errorText,
  type Business,
  type DeviceAllocation,
  type ExpenseInventoryLink,
  type ExpenseOption,
  type InventoryAdjustment,
  type InventoryItem,
  type InventoryMovement,
  type InventoryRecipe,
  type Product,
  type ProductRecipeLink,
  type ReturnableItem,
} from "./inventory-model";

const url = import.meta.env.VITE_SUPABASE_URL,
  key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const client = url && key ? createBackendClient(url, key) : null;

function deviceId() {
  let id = localStorage.getItem("nomos-sync-device-id");
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem("nomos-sync-device-id", id);
  }
  return id;
}

/** Loads Inventario for the signed-in person, online from the backend or offline from this device. */
export function useInventory() {
  const [session, setSession] = useState<Session | null>(null),
    [business, setBusiness] = useState<Business | null>(null),
    [authorization, setAuthorization] = useState<LocalDeviceAuthorization | null>(null),
    [actor, setActor] = useState<string | null>(null),
    [permissions, setPermissions] = useState<Record<string, boolean> | null>(null);
  const [loading, setLoading] = useState(true),
    [loadError, setLoadError] = useState(""),
    [offlineSnapshotMissing, setOfflineSnapshotMissing] = useState(false);
  const [expiredAt, setExpiredAt] = useState<number>();
  const expiresAt = authorization?.expiresAt;
  useEffect(() => {
    if (expiresAt === undefined) return;
    const timer = window.setTimeout(
      () => setExpiredAt(expiresAt),
      Math.max(0, expiresAt - Date.now()),
    );
    return () => window.clearTimeout(timer);
  }, [expiresAt]);
  const [items, setItems] = useState<InventoryItem[]>([]),
    [products, setProducts] = useState<Product[]>([]);
  const [movements, setMovements] = useState<InventoryMovement[]>([]),
    [expenses, setExpenses] = useState<ExpenseOption[]>([]),
    [links, setLinks] = useState<ExpenseInventoryLink[]>([]);
  const [allocations, setAllocations] = useState<DeviceAllocation[]>([]);
  const [adjustments, setAdjustments] = useState<InventoryAdjustment[]>([]),
    [returnableItems, setReturnableItems] = useState<ReturnableItem[]>([]);
  const [inventoryRecipes, setInventoryRecipes] = useState<InventoryRecipe[]>([]),
    [productRecipeLinks, setProductRecipeLinks] = useState<ProductRecipeLink[]>([]);
  const [drafts, setDrafts] = useState<InventoryDraft[]>([]);
  const load = useCallback(async () => {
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
      if (!local) {
        setOfflineSnapshotMissing(true);
        return;
      }
      const actorId = getLocalActiveUser(local.businessId);
      setPermissions(
        local.authorizedUsers.find((person) => person.id === (actorId ?? session.user.id))
          ?.permissions ?? null,
      );
      setAuthorization(local);
      setActor(actorId);
      setBusiness(local.snapshot.business as Business);
      const snapshot = await inventoryStorage.read(local.businessId);
      setOfflineSnapshotMissing(!snapshot);
      setItems(snapshot?.items ?? []);
      setDrafts(await inventoryStorage.list(local.businessId));
      return;
    }
    const membership = await client
      .from("business_members")
      .select("business_id,permissions")
      .eq("user_id", session.user.id)
      .limit(1)
      .maybeSingle();
    if (membership.error) throw membership.error;
    const member = membership.data;
    if (!member) {
      setBusiness(null);
      setPermissions(null);
      return;
    }
    const businessId = member.business_id;
    const memberPermissions = member.permissions as Record<string, boolean>;
    setPermissions(memberPermissions);
    setOfflineSnapshotMissing(false);
    const local =
      authorizations.find(
        (entry) => entry.businessId === businessId && entry.deviceId === deviceId(),
      ) ?? null;
    setAuthorization(local);
    setActor(getLocalActiveUser(businessId));
    const profile = await client
      .from("test_businesses")
      .select("id,name,enabled_modules,accent,currency,locale,time_zone")
      .eq("id", businessId)
      .single();
    if (profile.error) throw profile.error;
    setBusiness(profile.data);
    if (memberPermissions["inventory.write"]) {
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
      const currentItems = inventory.data as InventoryItem[];
      setProducts(catalog.data as Product[]);
      setMovements(movementRows.data as InventoryMovement[]);
      setAllocations(allocationRows.data as DeviceAllocation[]);
      setAdjustments(adjustmentRows.data as InventoryAdjustment[]);
      setReturnableItems(returnRows.data as ReturnableItem[]);
      setInventoryRecipes(recipeRows.data as InventoryRecipe[]);
      setProductRecipeLinks(recipeLinks.data as ProductRecipeLink[]);
      await inventoryStorage.save({ businessId: profile.data.id, items: currentItems });
      setDrafts(await inventoryStorage.list(profile.data.id));
      if (profile.data.enabled_modules.includes("gastos") && memberPermissions["expenses.write"]) {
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
  }, []);
  useEffect(() => {
    void Promise.resolve()
      .then(load)
      .catch((cause) => setLoadError(errorText(cause)))
      .finally(() => setLoading(false));
  }, [load]);

  async function refreshDrafts(businessId: string) {
    setDrafts(await inventoryStorage.list(businessId));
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
    if (business) await refreshDrafts(business.id);
    await load();
    return result.data;
  }

  return {
    session,
    business,
    authorization,
    actor,
    permissions,
    loading,
    loadError,
    offlineSnapshotMissing,
    authorizationExpired: expiresAt === expiredAt,
    items,
    products,
    movements,
    expenses,
    links,
    allocations,
    adjustments,
    returnableItems,
    inventoryRecipes,
    productRecipeLinks,
    drafts,
    load,
    refreshDrafts,
    syncDraft,
  };
}
