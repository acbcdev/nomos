import { useState } from "react";
import { ChevronRight } from "lucide-react";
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

// Ficha: Costos belongs to the recipe. One column; every row opens in place. With «Consultar costos» the
// closed row already shows the estimate and the open recipe IS its cost sheet (each ingredient with its cost).
type Open = null | { t: "recipe"; id: string; edit: boolean } | { t: "note"; id: string };

export function Ficha({ n, perms }: VariantProps) {
  const [open, setOpen] = useState<Open>(null);
  const [composing, setComposing] = useState<null | "note" | "recipe">(null);
  if (!perms.notes) return <Blocked />;
  const toggle = (next: NonNullable<Open>) =>
    setOpen(open && open.t === next.t && open.id === next.id ? null : next);
  return (
    <div className="n-page q-ficha">
      <Head>
        <button
          className="n-button"
          onClick={() => setComposing(composing === "note" ? null : "note")}
        >
          Nuevo apunte
        </button>
        <button
          className="n-button"
          onClick={() => setComposing(composing === "recipe" ? null : "recipe")}
        >
          Nueva receta
        </button>
      </Head>
      <OfflineStrip n={n} />
      {composing && (
        <section
          className="q-compose"
          aria-label={composing === "note" ? "Nuevo apunte" : "Nueva receta"}
        >
          <h2 className="q-side-title">{composing === "note" ? "Nuevo apunte" : "Nueva receta"}</h2>
          {composing === "note" ? (
            <NoteForm n={n} onDone={() => setComposing(null)} />
          ) : (
            <RecipeEditor
              n={n}
              recipe={null}
              onDone={(id) => (setComposing(null), setOpen({ t: "recipe", id, edit: false }))}
              onCancel={() => setComposing(null)}
            />
          )}
        </section>
      )}
      <section className="n-section">
        <header className="n-section-head">
          <h2>Recetas</h2>
          <span className="n-count">{n.recipes.length}</span>
        </header>
        {n.recipes.length === 0 && <p className="i-empty">Aún no hay recetas.</p>}
        <ul className="q-list">
          {n.recipes.map((r) => {
            const isOpen = open?.t === "recipe" && open.id === r.id;
            const s = perms.costs ? costLabel(n, r) : null;
            return (
              <li key={r.id} className="q-item" data-open={isOpen || undefined}>
                <button
                  className="q-row"
                  aria-expanded={isOpen}
                  onClick={() => toggle({ t: "recipe", id: r.id, edit: false })}
                >
                  <span>
                    <b>{r.name}</b>
                    <small>
                      v{r.version} · {yieldText(r)}
                    </small>
                  </span>
                  {s &&
                    (s.done ? (
                      <span className="n-amount">{s.text}</span>
                    ) : (
                      <span className="n-state" data-tone="warn">
                        {s.text}
                      </span>
                    ))}
                  <ChevronRight className="q-chev" size={16} aria-hidden="true" />
                </button>
                {isOpen && open.t === "recipe" && (
                  <div className="q-open">
                    {open.edit ? (
                      <RecipeEditor
                        n={n}
                        recipe={r}
                        onDone={() => setOpen({ t: "recipe", id: r.id, edit: false })}
                        onCancel={() => setOpen({ t: "recipe", id: r.id, edit: false })}
                      />
                    ) : (
                      <>
                        {perms.costs ? (
                          <>
                            {r.description && <p className="q-desc">{r.description}</p>}
                            <CostBlock n={n} recipe={r} perms={perms} />
                          </>
                        ) : (
                          <>
                            <RecipeRead recipe={r} />
                            <p className="n-help">
                              {"Los costos necesitan el permiso «Consultar costos»."}
                            </p>
                          </>
                        )}
                        <div className="q-actions">
                          <button
                            className="n-button"
                            onClick={() => setOpen({ t: "recipe", id: r.id, edit: true })}
                          >
                            Editar nueva versión
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>
      <section className="n-section">
        <header className="n-section-head">
          <h2>Apuntes</h2>
          <span className="n-count">{n.notes.length}</span>
        </header>
        {n.notes.length === 0 && <p className="i-empty">Aún no hay apuntes.</p>}
        <ul className="q-list">
          {n.notes.map((x) => {
            const isOpen = open?.t === "note" && open.id === x.id;
            return (
              <li key={x.id} className="q-item" data-open={isOpen || undefined}>
                <button
                  className="q-row"
                  aria-expanded={isOpen}
                  onClick={() => toggle({ t: "note", id: x.id })}
                >
                  <span>
                    <b>{x.title}</b>
                    {!isOpen && <small className="q-clip">{x.body}</small>}
                  </span>
                  <span className="n-count">{x.at}</span>
                  <ChevronRight className="q-chev" size={16} aria-hidden="true" />
                </button>
                {isOpen && (
                  <div className="q-open">
                    <NoteBody note={x} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
