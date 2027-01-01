import { useState } from "react";
import {
  Blocked,
  CostBlock,
  Head,
  NoteBody,
  NoteForm,
  OfflineStrip,
  RecipeEditor,
  RecipeRead,
  costLabel,
  yieldText,
  type VariantProps,
} from "../parts";

// Panel: the index (recetas + apuntes) stays on the left; the fixed panel on the right reads, edits or creates.
// Costos is a mode of the recipe panel (Receta · Costo), not a destination. Same pattern as Gastos.
type Sel =
  | { t: "new-note" }
  | { t: "new-recipe" }
  | { t: "note"; id: string }
  | { t: "recipe"; id: string; mode: "read" | "cost" | "edit" };
type Filter = "all" | "recipes" | "notes";

export function Panel({ n, perms }: VariantProps) {
  const [sel, setSel] = useState<Sel>({ t: "new-note" });
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  if (!perms.notes) return <Blocked />;
  const match = (s: string) => s.toLowerCase().includes(q.trim().toLowerCase());
  const recipes = n.recipes.filter((r) => match(r.name) || r.lines.some((l) => match(l.name)));
  const notes = n.notes.filter((x) => match(x.title) || match(x.body));
  const showR = filter !== "notes";
  const showN = filter !== "recipes";
  const recipe = sel.t === "recipe" ? n.recipes.find((r) => r.id === sel.id) : undefined;
  const note = sel.t === "note" ? n.notes.find((x) => x.id === sel.id) : undefined;
  const mode = sel.t === "recipe" ? sel.mode : null;
  return (
    <div className="n-page q-panel">
      <Head>
        <button className="n-button" onClick={() => setSel({ t: "new-note" })}>
          Nuevo apunte
        </button>
        <button className="n-button" onClick={() => setSel({ t: "new-recipe" })}>
          Nueva receta
        </button>
      </Head>
      <div className="q-duo">
        <div className="q-main">
          <OfflineStrip n={n} />
          <div className="q-tools">
            <div className="n-filter" role="group" aria-label="Mostrar">
              {(
                [
                  ["all", "Todo"],
                  ["recipes", "Recetas"],
                  ["notes", "Apuntes"],
                ] as const
              ).map(([id, label]) => (
                <button key={id} aria-pressed={filter === id} onClick={() => setFilter(id)}>
                  {label}
                </button>
              ))}
            </div>
            <input
              className="i-in i-search"
              type="search"
              aria-label="Buscar"
              placeholder="Buscar"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          {showR && (
            <section className="n-section">
              <header className="n-section-head">
                <h2>Recetas</h2>
                <span className="n-count">{recipes.length}</span>
              </header>
              {recipes.length === 0 && (
                <p className="i-empty">{q ? "Ninguna receta coincide." : "Aún no hay recetas."}</p>
              )}
              <ul className="q-list">
                {recipes.map((r) => {
                  const s = perms.costs ? costLabel(n, r) : null;
                  return (
                    <li key={r.id}>
                      <button
                        className="q-row"
                        aria-pressed={sel.t === "recipe" && sel.id === r.id}
                        onClick={() => setSel({ t: "recipe", id: r.id, mode: "read" })}
                      >
                        <span>
                          <b>{r.name}</b>
                          <small>
                            v{r.version} · {yieldText(r)}
                          </small>
                        </span>
                        {s && (
                          <span className="n-state" data-tone={s.done ? "ok" : "warn"}>
                            {s.done ? "Costo completo" : "Costo incompleto"}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
          {showN && (
            <section className="n-section">
              <header className="n-section-head">
                <h2>Apuntes</h2>
                <span className="n-count">{notes.length}</span>
              </header>
              {notes.length === 0 && (
                <p className="i-empty">{q ? "Ningún apunte coincide." : "Aún no hay apuntes."}</p>
              )}
              <ul className="q-list">
                {notes.map((x) => (
                  <li key={x.id}>
                    <button
                      className="q-row"
                      aria-pressed={sel.t === "note" && sel.id === x.id}
                      onClick={() => setSel({ t: "note", id: x.id })}
                    >
                      <span>
                        <b>{x.title}</b>
                        <small className="q-clip">{x.body}</small>
                      </span>
                      <span className="n-count">{x.at}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
        <aside className="q-side" aria-label="Detalle">
          {sel.t === "new-note" && (
            <>
              <h2 className="q-side-title">Nuevo apunte</h2>
              <NoteForm n={n} />
            </>
          )}
          {sel.t === "new-recipe" && (
            <>
              <h2 className="q-side-title">Nueva receta</h2>
              <RecipeEditor
                n={n}
                recipe={null}
                onDone={(id) => setSel({ t: "recipe", id, mode: "read" })}
                onCancel={() => setSel({ t: "new-note" })}
              />
            </>
          )}
          {note && (
            <>
              <header className="q-side-head">
                <div>
                  <p className="n-eyebrow">Apunte</p>
                  <h2>{note.title}</h2>
                </div>
                <button className="i-quiet" onClick={() => setSel({ t: "new-note" })}>
                  Nuevo apunte
                </button>
              </header>
              <NoteBody note={note} />
            </>
          )}
          {recipe && sel.t === "recipe" && (
            <>
              <header className="q-side-head">
                <div>
                  <p className="n-eyebrow">Receta</p>
                  <h2>{mode === "edit" ? `Nueva versión: ${recipe.name}` : recipe.name}</h2>
                </div>
              </header>
              {mode !== "edit" && (
                <div className="q-modebar">
                  <div className="n-filter q-mode" role="group" aria-label="Vista de la receta">
                    <button
                      aria-pressed={mode === "read"}
                      onClick={() => setSel({ ...sel, mode: "read" })}
                    >
                      Receta
                    </button>
                    <button
                      aria-pressed={mode === "cost"}
                      onClick={() => setSel({ ...sel, mode: "cost" })}
                    >
                      Costo
                    </button>
                  </div>
                  <button className="i-quiet" onClick={() => setSel({ ...sel, mode: "edit" })}>
                    Editar nueva versión
                  </button>
                </div>
              )}
              {mode === "read" && <RecipeRead recipe={recipe} />}
              {mode === "cost" && <CostBlock n={n} recipe={recipe} perms={perms} />}
              {mode === "edit" && (
                <RecipeEditor
                  n={n}
                  recipe={recipe}
                  onDone={(id) => setSel({ t: "recipe", id, mode: "read" })}
                  onCancel={() => setSel({ ...sel, mode: "read" })}
                />
              )}
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
