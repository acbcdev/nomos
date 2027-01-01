import { useEffect, useRef, useState } from "react";
import { Plus, X } from "lucide-react";
import { RejectedOperations } from "@/business/rejected-operations";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ActionResult } from "@/sync/keep";
import { NoteRecipeCard } from "./note-recipe-card";
import type { NotesActions } from "./notes-actions";
import { buildNotesItems, formatNoteDate, type RecipeDraft, type RecipeExtra } from "./notes-model";
import type { NotesView } from "./notes-view";
import { RecipeReadPanel } from "./recipe-read-panel";
import { SideComposer } from "./side-composer";

/** What the side panel shows. Each new `nonce` starts a blank form. */
type Panel =
  | { t: "new"; kind: "recipe" | "note"; nonce: number }
  | { t: "item"; kind: "recipe" | "note"; id: string; edit?: boolean };

export function NotesBoard({
  view,
  actions,
  onDiscard,
}: {
  view: NotesView;
  actions: NotesActions;
  onDiscard: (id: string) => void;
}) {
  const { business, notes, recipes, sources, costInputs, canReadCosts } = view;
  const [panel, setPanel] = useState<Panel>({ t: "new", kind: "note", nonce: 0 });
  const [query, setQuery] = useState("");
  const [manualPrices, setManualPrices] = useState<Record<string, string>>({});
  const [extrasByRecipe, setExtrasByRecipe] = useState<Record<string, RecipeExtra[]>>({});
  const [working, setWorking] = useState(false);
  const [result, setResult] = useState<ActionResult | null>(null);
  const aside = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!result?.ok) return;
    const timer = setTimeout(() => setResult(null), 4000);
    return () => clearTimeout(timer);
  }, [result]);

  const first = useRef(panel);
  useEffect(() => {
    // On a phone the panel sits below the list, out of sight.
    if (panel !== first.current && window.innerWidth < 960)
      aside.current?.scrollIntoView({ block: "start" });
  }, [panel]);

  function open(next: Panel) {
    setPanel(next);
    setResult(null);
  }
  const startNew = (kind: "recipe" | "note") => open({ t: "new", kind, nonce: Date.now() });

  async function run(task: () => Promise<ActionResult>) {
    setWorking(true);
    const done = await task();
    setResult(done);
    setWorking(false);
    return done.ok;
  }

  async function saveNote(title: string, body: string) {
    if (await run(() => actions.saveNote(title, body)))
      setPanel({ t: "new", kind: "note", nonce: Date.now() });
  }

  async function saveRecipe(draft: RecipeDraft) {
    const id = crypto.randomUUID();
    if (await run(() => actions.saveRecipe(draft, id)))
      setPanel({ t: "item", kind: "recipe", id: draft.recipeId ?? id });
  }

  const items = buildNotesItems(recipes, notes, query);
  const recipe =
    panel.t === "item" && panel.kind === "recipe"
      ? recipes.find(({ id }) => id === panel.id)
      : undefined;
  const note =
    panel.t === "item" && panel.kind === "note"
      ? notes.find(({ id }) => id === panel.id)
      : undefined;
  const composer = {
    sources,
    working,
    onSaveNote: (title: string, body: string) => void saveNote(title, body),
    onSaveRecipe: (draft: RecipeDraft) => void saveRecipe(draft),
  };

  return (
    <>
      <div className="mb-8 flex flex-wrap items-center gap-2">
        <Button type="button" onClick={() => startNew("note")}>
          <Plus data-icon="inline-start" aria-hidden="true" /> Nuevo apunte
        </Button>
        <Button type="button" variant="outline" onClick={() => startNew("recipe")}>
          <Plus data-icon="inline-start" aria-hidden="true" /> Nueva receta
        </Button>
      </div>
      <RejectedOperations
        label="Notas por resolver"
        rejected={view.rejected}
        onDiscard={onDiscard}
      />
      <div className="grid items-start gap-x-10 gap-y-8 min-[960px]:grid-cols-[minmax(0,1fr)_30rem]">
        <div className="min-w-0">
          <Input
            type="search"
            aria-label="Buscar notas y recetas"
            placeholder="Buscar apuntes o recetas…"
            className="mb-5 h-10 min-h-10! max-w-[20rem]"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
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
                    extras={extrasByRecipe[item.key] ?? []}
                    active={panel.t === "item" && panel.id === item.key}
                    onPick={() => open({ t: "item", kind: item.kind, id: item.key })}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>

        <aside
          ref={aside}
          aria-label="Nota"
          className="relative min-w-0 scroll-mt-24 rounded-lg border border-border bg-card p-5 min-[960px]:sticky min-[960px]:top-24 min-[960px]:max-h-[calc(100dvh-7rem)] min-[960px]:overflow-y-auto"
        >
          {result?.ok && (
            <p role="status" className="mb-3 text-[0.8125rem] font-medium">
              {result.message}
            </p>
          )}
          {(note || recipe) && (
            <button
              type="button"
              aria-label="Cerrar y volver a nota nueva"
              className="absolute top-3 right-3 grid size-9 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
              onClick={() => startNew("note")}
            >
              <X size={18} aria-hidden="true" />
            </button>
          )}
          {note ? (
            <article className="grid gap-3 pr-7">
              <h2 className="font-serif text-[1.5rem] leading-tight font-normal tracking-[-0.02em] wrap-anywhere">
                {note.title}
              </h2>
              <p className="text-[0.8125rem] text-muted-foreground">
                {formatNoteDate(note.created_at, business.locale, business.time_zone)}
              </p>
              <p className="text-[0.9375rem] leading-relaxed whitespace-pre-wrap">{note.body}</p>
              <p className="text-[0.8125rem] text-muted-foreground">
                Los apuntes no se editan ni se borran.
              </p>
            </article>
          ) : recipe && panel.t === "item" && !panel.edit ? (
            <RecipeReadPanel
              recipe={recipe}
              business={business}
              costInputs={costInputs}
              canReadCosts={canReadCosts}
              manualPrices={manualPrices}
              extras={extrasByRecipe[recipe.id] ?? []}
              onChangeManual={(key, value) =>
                setManualPrices((current) => ({ ...current, [key]: value }))
              }
              onChangeExtras={(next) =>
                setExtrasByRecipe((current) => ({ ...current, [recipe.id]: next }))
              }
              onEdit={() => open({ ...panel, edit: true })}
            />
          ) : recipe && panel.t === "item" ? (
            <SideComposer
              key={`${recipe.id}-v${recipe.version}`}
              {...composer}
              baseRecipe={recipe}
              onCancel={() => open({ ...panel, edit: false })}
            />
          ) : (
            <SideComposer
              key={panel.t === "new" ? panel.nonce : 0}
              {...composer}
              baseRecipe={null}
              startAsRecipe={panel.kind === "recipe"}
            />
          )}
          {result && !result.ok && (
            <p role="alert" className="mt-3 text-[0.8125rem] text-destructive">
              {result.message}
            </p>
          )}
        </aside>
      </div>
    </>
  );
}
