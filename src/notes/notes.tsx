import { useState } from "react";
import { X } from "lucide-react";
import { BusinessFrame } from "@/business/business-frame";
import { ModuleAccessNotice } from "@/business/module-access";
import { Lede, PageHead, State } from "@/business/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useOnline } from "@/lib/use-online";
import { NoteRecipeCard } from "./note-recipe-card";
import { buildNotesItems, formatNoteDate, type RecipeDraft, type RecipeExtra } from "./notes-model";
import { RecipeCreateSection } from "./recipe-create-section";
import { RecipeReadPanel } from "./recipe-read-panel";
import { SideComposer } from "./side-composer";
import { client, useNotes } from "./use-notes";
import { useRecipeCostInputs } from "./use-recipe-costs";

/** What the side panel shows. Each new `nonce` starts a blank note. */
type PanelView =
  | { t: "new"; nonce: number }
  | { t: "item"; kind: "recipe" | "note"; id: string; edit?: boolean };

export function Notes() {
  const {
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
  } = useNotes();
  const [view, setView] = useState<PanelView>({ t: "new", nonce: 0 });
  const [panelRecipeMode, setPanelRecipeMode] = useState(false);
  const [createKey, setCreateKey] = useState(() => crypto.randomUUID());
  const [query, setQuery] = useState("");
  const [manualPrices, setManualPrices] = useState<Record<string, string>>({});
  const [extrasByRecipe, setExtrasByRecipe] = useState<Record<string, RecipeExtra[]>>({});
  const online = useOnline();
  const { inputs: costInputs, costError } = useRecipeCostInputs(
    business?.id,
    Boolean(canWrite && canReadCosts && business?.enabled_modules.includes("notas")),
  );

  const handleSaveRecipe = (draft: RecipeDraft) =>
    saveRecipe(draft, (id) => {
      setView({ t: "item", kind: "recipe", id });
      setPanelRecipeMode(false);
      setCreateKey(crypto.randomUUID());
    });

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
                  <SideComposer
                    key={view.t === "new" ? view.nonce : 0}
                    baseRecipe={null}
                    sources={sources}
                    online={online}
                    working={working}
                    onSaveNote={saveNote}
                    onSaveRecipe={handleSaveRecipe}
                    onRecipeModeChange={setPanelRecipeMode}
                  >
                    {feedbackMessages}
                  </SideComposer>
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
                  <SideComposer
                    key={`${selectedRecipe.id}-v${selectedRecipe.version}`}
                    baseRecipe={selectedRecipe}
                    sources={sources}
                    online={online}
                    working={working}
                    onSaveNote={saveNote}
                    onSaveRecipe={handleSaveRecipe}
                    onRecipeModeChange={setPanelRecipeMode}
                    onCancel={() => setView({ ...view, edit: false })}
                  >
                    {feedbackMessages}
                  </SideComposer>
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
