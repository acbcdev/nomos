import { useEffect, useState, type FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { X } from "lucide-react";
import { createBackendClient, getSessionOrCreateAnonymous } from "@/backend/client";
import { BusinessFrame } from "@/business/business-frame";
import { ModuleAccessNotice } from "@/business/module-access";
import { Lede, PageHead, State } from "@/business/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getLocalActiveUser, readLocalAuthorizations } from "@/devices/local-authorization";
import type { LocalDeviceAuthorization } from "@/devices/local-authorization";
import { attempt } from "@/lib/utils";
import { useOnline } from "@/lib/use-online";
import {
  buildNotesItems,
  formatNoteDate,
  newIngredientLine,
  type IngredientLine,
  type IngredientSource,
  type NoteRecord,
  type NotesBusiness,
  type RecipeExtra,
  type RecipeRecord,
} from "./notes-model";
import {
  NoteRecipeCard,
  RecipeFieldsBlock,
  RecipeReadPanel,
  UnifiedSideComposer,
  type NotesPanelView,
  type SubmitNoteAction,
} from "./notes-panel";
import { useRecipeCostInputs } from "./use-recipe-costs";
import "../business/business.css";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const client = url && key ? createBackendClient(url, key) : null;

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

function RecipeCreateSection({
  sources,
  online,
  working,
  onSaveRecipe,
}: {
  sources: IngredientSource[];
  online: boolean;
  working: boolean;
  onSaveRecipe: (payload: {
    recipeId: string | null;
    name: string;
    description: string;
    yieldQuantity: string;
    yieldUnit: string;
    ingredients: IngredientLine[];
  }) => void;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [yieldQuantity, setYieldQuantity] = useState("");
  const [yieldUnit, setYieldUnit] = useState("");
  const [ingredients, setIngredients] = useState<IngredientLine[]>(() => [newIngredientLine()]);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!online) return;
    onSaveRecipe({
      recipeId: null,
      name: name.trim(),
      description,
      yieldQuantity,
      yieldUnit,
      ingredients,
    });
  }

  return (
    <section className="business-card mt-12">
      <h2>Receta nueva</h2>
      <p>
        Las cantidades, unidades y resultado son referencias para consultar y estimar. Guardar no
        crea producción, gasto, reserva ni consumo.
      </p>
      <form onSubmit={submit}>
        <RecipeFieldsBlock
          idPrefix="create"
          name={name}
          description={description}
          yieldQuantity={yieldQuantity}
          yieldUnit={yieldUnit}
          ingredients={ingredients}
          sources={sources}
          online={online}
          working={working}
          submitLabel="Guardar receta"
          onName={setName}
          onDescription={setDescription}
          onYieldQuantity={setYieldQuantity}
          onYieldUnit={setYieldUnit}
          onUpdateIngredient={(id, patch) =>
            setIngredients((current) =>
              current.map((item) => (item.id === id ? { ...item, ...patch } : item)),
            )
          }
          onAddIngredient={() => setIngredients((current) => [...current, newIngredientLine()])}
          onRemoveIngredient={(id) =>
            setIngredients((current) => current.filter((item) => item.id !== id))
          }
        />
      </form>
    </section>
  );
}

export function Notes() {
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
  const [view, setView] = useState<NotesPanelView>({ t: "new", nonce: 0 });
  const [panelRecipeMode, setPanelRecipeMode] = useState(false);
  const [createKey, setCreateKey] = useState(() => crypto.randomUUID());
  const [query, setQuery] = useState("");
  const [manualPrices, setManualPrices] = useState<Record<string, string>>({});
  const [extrasByRecipe, setExtrasByRecipe] = useState<Record<string, RecipeExtra[]>>({});
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const online = useOnline();
  const { inputs: costInputs, costError } = useRecipeCostInputs(
    business?.id,
    Boolean(canWrite && canReadCosts && business?.enabled_modules.includes("notas")),
  );

  async function load() {
    if (!client) return;
    const currentSession = await getSessionOrCreateAnonymous(client);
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

  const submit: SubmitNoteAction = async (action) => {
    setWorking(true);
    setError("");
    setNotice("");
    const failure = await attempt(async () => {
      setNotice(await action());
      await load();
    });
    if (failure) setError(errorText(failure.cause));
    setWorking(false);
  };

  function handleSaveNote(title: string, body: string) {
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

  function handleSaveRecipe(payload: {
    recipeId: string | null;
    name: string;
    description: string;
    yieldQuantity: string;
    yieldUnit: string;
    ingredients: IngredientLine[];
  }) {
    if (!business) return;
    void submit(async () => {
      const result = await client!.rpc("save_business_recipe", {
        p_operation_id: crypto.randomUUID(),
        p_business_id: business.id,
        p_recipe_id: payload.recipeId,
        p_name: payload.name,
        p_description: payload.description,
        p_yield_quantity: payload.yieldQuantity ? Number(payload.yieldQuantity) : null,
        p_yield_unit: payload.yieldQuantity ? payload.yieldUnit : null,
        p_ingredients: payload.ingredients.map((line) => ({
          name: line.name.trim(),
          quantity: line.quantity,
          unit: line.unit,
          inventory_item_id: line.inventoryItemId,
        })),
      });
      if (result.error) throw result.error;
      setView({ t: "item", kind: "recipe", id: result.data.id });
      setPanelRecipeMode(false);
      setCreateKey(crypto.randomUUID());
      return "Receta guardada como referencia. No registra producción ni consume existencias.";
    });
  }

  function resetToNewNote() {
    setView({ t: "new", nonce: Date.now() });
    setPanelRecipeMode(false);
  }

  if (!client)
    return (
      <main className="mx-auto w-full max-w-[76rem] px-[clamp(20px,4vw,40px)] pt-6 pb-14">
        <PageHead eyebrow="Gestión" title="Notas">
          <Lede>Configura el backend local para continuar.</Lede>
        </PageHead>
      </main>
    );

  const activePerson = authorization?.authorizedUsers.find((item) => item.id === actorId);
  const items = buildNotesItems(recipes, notes, query);
  const selectedRecipe =
    view.t === "item" && view.kind === "recipe"
      ? (recipes.find((recipe) => recipe.id === view.id) ?? null)
      : null;
  const selectedNote =
    view.t === "item" && view.kind === "note"
      ? (notes.find((note) => note.id === view.id) ?? null)
      : null;
  const editingRecipeInPanel =
    Boolean(view.t === "item" && view.edit && selectedRecipe) ||
    Boolean(view.t === "new" && panelRecipeMode);

  const feedbackMessages = (
    <div className="mt-3 grid gap-1 text-[0.8125rem]">
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="text-foreground">
          {notice}
        </p>
      )}
    </div>
  );

  return (
    <BusinessFrame
      business={business}
      permissions={permissions}
      active="notas"
      operator={activePerson?.email}
      device={authorization?.name}
    >
      <main
        id="business-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-[76rem] px-[clamp(20px,4vw,40px)] pt-4 pb-16 outline-none min-[860px]:pt-8"
      >
        <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
          <PageHead eyebrow="Gestión" title="Notas" className="mb-0!">
            <Lede>
              {business?.name ? `${business.name} · ` : ""}Notas del negocio; con ingredientes son
              recetas. Una receta es una referencia escrita; guardarla no registra producción.
            </Lede>
          </PageHead>
          {session && business?.enabled_modules.includes("notas") && canWrite && (
            <Button type="button" variant="outline" onClick={resetToNewNote}>
              Nueva nota
            </Button>
          )}
        </div>

        {loading ? (
          <p className="text-[0.875rem] text-muted-foreground" role="status">
            Cargando notas…
          </p>
        ) : !session ? (
          <>
            <ModuleAccessNotice cause={{ kind: "no-session" }} />
            {feedbackMessages}
          </>
        ) : !business?.enabled_modules.includes("notas") ? (
          <>
            <ModuleAccessNotice cause={{ kind: "module-disabled", moduleName: "Notas" }} />
            {feedbackMessages}
          </>
        ) : !canWrite ? (
          <>
            <ModuleAccessNotice
              cause={{
                kind: "no-permission",
                moduleName: "Notas",
                permissionLabel: "Operar Notas",
                operator: activePerson?.email,
                device: authorization?.name,
                canSwitchPerson: (authorization?.authorizedUsers.length ?? 0) > 1,
              }}
            />
            {feedbackMessages}
          </>
        ) : (
          <>
            {!online && (
              <div className="mb-5 rounded-lg border border-border bg-card px-4 py-3">
                <State tone="warn">
                  Sin conexión. Puedes leer lo ya cargado; guardar necesita conexión.
                </State>
              </div>
            )}
            <div className="grid items-start gap-x-10 gap-y-8 min-[960px]:grid-cols-[minmax(0,1fr)_30rem]">
              <div className="min-w-0">
                <div className="mb-5">
                  <Input
                    type="search"
                    aria-label="Buscar notas y recetas"
                    placeholder="Buscar notas o recetas…"
                    className="h-10 min-h-10! max-w-[20rem]"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                  />
                </div>
                {items.length === 0 ? (
                  <p className="border-t border-border py-4 text-[0.8125rem] text-muted-foreground">
                    {query.trim() ? "Nada coincide." : "Aún no hay apuntes ni recetas."}
                  </p>
                ) : (
                  <ul className="columns-1 gap-3 space-y-3 sm:columns-2">
                    {items.map((item) => (
                      <li key={item.key} className="break-inside-avoid">
                        <NoteRecipeCard
                          item={item}
                          business={business}
                          costInputs={costInputs}
                          canReadCosts={canReadCosts}
                          manualPrices={manualPrices}
                          extras={
                            item.kind === "recipe" ? (extrasByRecipe[item.recipe.id] ?? []) : []
                          }
                          active={view.t === "item" && view.id === item.key}
                          onPick={() => {
                            setPanelRecipeMode(false);
                            setView({ t: "item", kind: item.kind, id: item.key });
                          }}
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <aside
                aria-label="Nota"
                className="relative min-w-0 rounded-lg border border-border bg-card p-5 min-[960px]:sticky min-[960px]:top-24 min-[960px]:max-h-[calc(100dvh-7rem)] min-[960px]:overflow-y-auto"
              >
                {view.t === "item" && (selectedNote || selectedRecipe) && (
                  <button
                    type="button"
                    aria-label="Cerrar y volver a nota nueva"
                    className="absolute top-3 right-3 grid size-9 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                    onClick={resetToNewNote}
                  >
                    <X size={18} aria-hidden="true" />
                  </button>
                )}

                {view.t === "new" || (!selectedNote && !selectedRecipe) ? (
                  <UnifiedSideComposer
                    key={view.t === "new" ? view.nonce : 0}
                    baseRecipe={null}
                    sources={sources}
                    online={online}
                    working={working}
                    onSaveNote={handleSaveNote}
                    onSaveRecipe={handleSaveRecipe}
                    onRecipeModeChange={setPanelRecipeMode}
                  >
                    {feedbackMessages}
                  </UnifiedSideComposer>
                ) : selectedNote ? (
                  <article className="grid gap-3 pr-7">
                    <h2 className="font-serif text-[1.5rem] leading-tight font-normal tracking-[-0.02em] wrap-anywhere">
                      {selectedNote.title}
                    </h2>
                    <p className="text-[0.8125rem] text-muted-foreground">
                      {formatNoteDate(selectedNote.created_at, business.locale, business.time_zone)}
                    </p>
                    <p className="whitespace-pre-wrap text-[0.9375rem] leading-relaxed">
                      {selectedNote.body}
                    </p>
                    <p className="text-[0.8125rem] text-muted-foreground">
                      Los apuntes no se editan ni se borran.
                    </p>
                    {feedbackMessages}
                  </article>
                ) : selectedRecipe && view.t === "item" && view.edit ? (
                  <UnifiedSideComposer
                    key={`${selectedRecipe.id}-v${selectedRecipe.version}`}
                    baseRecipe={selectedRecipe}
                    sources={sources}
                    online={online}
                    working={working}
                    onSaveNote={handleSaveNote}
                    onSaveRecipe={handleSaveRecipe}
                    onRecipeModeChange={setPanelRecipeMode}
                    onCancel={() => setView({ ...view, edit: false })}
                  >
                    {feedbackMessages}
                  </UnifiedSideComposer>
                ) : selectedRecipe ? (
                  <div>
                    <RecipeReadPanel
                      recipe={selectedRecipe}
                      business={business}
                      costInputs={costInputs}
                      canReadCosts={canReadCosts}
                      costError={costError}
                      manualPrices={manualPrices}
                      extras={extrasByRecipe[selectedRecipe.id] ?? []}
                      onChangeManual={(lineKey, value) =>
                        setManualPrices((current) => ({ ...current, [lineKey]: value }))
                      }
                      onChangeExtras={(next) =>
                        setExtrasByRecipe((current) => ({ ...current, [selectedRecipe.id]: next }))
                      }
                      onEdit={() => {
                        setNotice(
                          "Editas una nueva versión de esta receta; las anteriores se conservan.",
                        );
                        setView({ t: "item", kind: "recipe", id: selectedRecipe.id, edit: true });
                      }}
                    />
                    {feedbackMessages}
                  </div>
                ) : null}
              </aside>
            </div>

            {!editingRecipeInPanel && (
              <RecipeCreateSection
                key={createKey}
                sources={sources}
                online={online}
                working={working}
                onSaveRecipe={handleSaveRecipe}
              />
            )}
          </>
        )}
      </main>
    </BusinessFrame>
  );
}
