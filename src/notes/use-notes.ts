import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { createBackendClient, getSession } from "@/backend/client";
import { getLocalActiveUser, readLocalAuthorizations } from "@/devices/local-authorization";
import type { LocalDeviceAuthorization } from "@/devices/local-authorization";
import { attempt } from "@/lib/utils";
import type {
  IngredientSource,
  NoteRecord,
  NotesBusiness,
  RecipeDraft,
  RecipeRecord,
} from "./notes-model";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const client = url && key ? createBackendClient(url, key) : null;

function errorText(error: unknown) {
  return error instanceof Error
    ? error.message
    : error && typeof error === "object" && "message" in error && typeof error.message === "string"
      ? error.message
      : "No se pudo completar la operación.";
}

function deviceId() {
  let id = localStorage.getItem("nomos-sync-device-id");
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem("nomos-sync-device-id", id);
  }
  return id;
}

/** What Notas shows for the active business, and the writes it can make. */
export function useNotes() {
  const [session, setSession] = useState<Session | null>(null);
  const [business, setBusiness] = useState<NotesBusiness | null>(null);
  const [authorization, setAuthorization] = useState<LocalDeviceAuthorization | null>(null);
  const [actorId, setActorId] = useState<string | null>(null);
  const [canWrite, setCanWrite] = useState(false);
  const [canReadCosts, setCanReadCosts] = useState(false);
  const [permissions, setPermissions] = useState<Record<string, boolean>>({});
  const [sources, setSources] = useState<IngredientSource[]>([]);
  const [notes, setNotes] = useState<NoteRecord[]>([]);
  const [recipes, setRecipes] = useState<RecipeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    if (!client) return;
    const currentSession = await getSession(client);
    setSession(currentSession);
    if (!currentSession) return;
    const localAuthorizations = await readLocalAuthorizations();
    const membership = await client
      .from("business_members")
      .select("business_id,permissions")
      .eq("user_id", currentSession.user.id)
      .limit(1)
      .single();
    if (membership.error) throw membership.error;
    const granted = membership.data.permissions as Record<string, boolean>;
    const permission = granted["notes.write"];
    setPermissions(granted);
    setCanWrite(Boolean(permission));
    setCanReadCosts(Boolean(granted["costs.read"]));

    const auth =
      localAuthorizations.find(
        (item) => item.businessId === membership.data.business_id && item.deviceId === deviceId(),
      ) ?? null;
    setAuthorization(auth);
    setActorId(getLocalActiveUser(membership.data.business_id));

    const profile = await client
      .from("test_businesses")
      .select("id,name,enabled_modules,currency,locale,time_zone,accent")
      .eq("id", membership.data.business_id)
      .single();
    if (profile.error) throw profile.error;
    setBusiness(profile.data as NotesBusiness);

    if (permission && profile.data.enabled_modules.includes("notas")) {
      const [noteRows, recipeRows] = await Promise.all([
        client.rpc("list_business_notes", { p_business_id: profile.data.id }),
        client.rpc("list_business_recipes", { p_business_id: profile.data.id }),
      ]);
      if (noteRows.error) throw noteRows.error;
      if (recipeRows.error) throw recipeRows.error;
      setNotes(noteRows.data as NoteRecord[]);
      setRecipes(recipeRows.data as unknown as RecipeRecord[]);
      if (profile.data.enabled_modules.includes("inventario")) {
        const items = await client.rpc("list_business_inventory_items", {
          p_business_id: profile.data.id,
        });
        if (items.error) throw items.error;
        setSources(
          items.data
            .filter((item) => item.item_kind === "ingredient")
            .map((item) => ({
              id: item.id,
              name: item.name,
              base_unit: item.base_unit,
            })),
        );
      } else {
        setSources([]);
      }
    }
  }

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- fetch on mount; setters run after awaits
    void load()
      .catch((cause) => setError(errorText(cause)))
      .finally(() => setLoading(false));
  }, []);

  async function submit(action: () => Promise<string>) {
    setWorking(true);
    setError("");
    setNotice("");
    const failure = await attempt(async () => {
      setNotice(await action());
      await load();
    });
    if (failure) setError(errorText(failure.cause));
    setWorking(false);
  }

  function saveNote(title: string, body: string) {
    if (!business) return;
    void submit(async () => {
      const result = await client!.rpc("create_business_note", {
        p_operation_id: crypto.randomUUID(),
        p_business_id: business.id,
        p_title: title,
        p_body: body,
      });
      if (result.error) throw result.error;
      return "Apunte guardado.";
    });
  }

  function saveRecipe(draft: RecipeDraft, onSaved: (recipeId: string) => void) {
    if (!business) return;
    void submit(async () => {
      const result = await client!.rpc("save_business_recipe", {
        p_operation_id: crypto.randomUUID(),
        p_business_id: business.id,
        p_recipe_id: draft.recipeId,
        p_name: draft.name,
        p_description: draft.description,
        p_yield_quantity: draft.yieldQuantity ? Number(draft.yieldQuantity) : null,
        p_yield_unit: draft.yieldQuantity ? draft.yieldUnit : null,
        p_ingredients: draft.ingredients.map((line) => ({
          name: line.name.trim(),
          quantity: line.quantity,
          unit: line.unit,
          inventory_item_id: line.inventoryItemId,
        })),
      });
      if (result.error) throw result.error;
      onSaved(result.data.id);
      return "Receta guardada como referencia. No registra producción ni consume existencias.";
    });
  }

  return {
    session,
    business,
    authorization,
    actorId,
    canWrite,
    canReadCosts,
    permissions,
    sources,
    notes,
    recipes,
    loading,
    working,
    error,
    notice,
    setNotice,
    saveNote,
    saveRecipe,
  };
}
