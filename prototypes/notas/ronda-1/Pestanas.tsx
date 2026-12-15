import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { Modal } from "../../gastos/parts";
import {
  Blocked,
  CloseIcon,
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

// Pestañas: one task per view. Apuntes, Recetas and Costos are three tabs; everything that opens (a note
// form, a recipe, its costs) opens in a sheet over the list, so the list never moves.
type Tab = "apuntes" | "recetas" | "costos";
type Open =
  | null
  | { t: "note" }
  | { t: "new" }
  | { t: "recipe"; id: string; edit: boolean }
  | { t: "cost"; id: string };

export function Pestanas({ n, perms }: VariantProps) {
  const [tab, setTab] = useState<Tab>("apuntes");
  const [open, setOpen] = useState<Open>(null);
  if (!perms.notes) return <Blocked />;
  const recipe =
    open && (open.t === "recipe" || open.t === "cost")
      ? n.recipes.find((r) => r.id === open.id)
      : undefined;
  const close = () => setOpen(null);
  const tabs: [Tab, string, number][] = [
    ["apuntes", "Apuntes", n.notes.length],
    ["recetas", "Recetas", n.recipes.length],
    ["costos", "Costos", n.recipes.length],
  ];
  return (
    <div className="n-page">
      <Head />
      <OfflineStrip n={n} />
      <div className="n-filter q-tabs" role="tablist" aria-label="Secciones de Notas">
        {tabs.map(([id, label, count]) => (
          <button
            key={id}
            role="tab"
            id={`tab-${id}`}
            aria-selected={tab === id}
            aria-controls="tab-panel"
            aria-pressed={tab === id}
            onClick={() => setTab(id)}
          >
            {label} <span className="n-count">{count}</span>
          </button>
        ))}
      </div>
      <section className="n-section" id="tab-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === "apuntes" && (
          <>
            <header className="n-section-head">
              <h2>Apuntes</h2>
              <button className="n-button q-right" onClick={() => setOpen({ t: "note" })}>
                Nuevo apunte
              </button>
            </header>
            {n.notes.length === 0 && <p className="i-empty">Aún no hay apuntes.</p>}
            <ul className="q-list">
              {n.notes.map((note) => (
                <li key={note.id}>
                  <details className="q-note">
                    <summary>
                      <span>
                        <b>{note.title}</b>
                        <small>{note.at}</small>
                      </span>
                      <ChevronRight size={16} aria-hidden="true" />
                    </summary>
                    <NoteBody note={note} />
                  </details>
                </li>
              ))}
            </ul>
          </>
        )}
        {tab === "recetas" && (
          <>
            <header className="n-section-head">
              <h2>Recetas</h2>
              <button className="n-button q-right" onClick={() => setOpen({ t: "new" })}>
                Nueva receta
              </button>
            </header>
            {n.recipes.length === 0 && <p className="i-empty">Aún no hay recetas.</p>}
            <ul className="q-list">
              {n.recipes.map((r) => (
                <li key={r.id}>
                  <button
                    className="q-row"
                    onClick={() => setOpen({ t: "recipe", id: r.id, edit: false })}
                  >
                    <span>
                      <b>{r.name}</b>
                      <small>
                        {yieldText(r)} · {r.lines.length} ingredientes
                      </small>
                    </span>
                    <span className="n-count">v{r.version}</span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
        {tab === "costos" && (
          <>
            <header className="n-section-head">
              <h2>Costos estimados</h2>
            </header>
            {!perms.costs ? (
              <p className="i-empty">
                Hace falta el permiso «Consultar costos» para ver precios de compra y estimaciones.
              </p>
            ) : n.recipes.length === 0 ? (
              <p className="i-empty">Guarda una receta para estimar sus costos.</p>
            ) : (
              <ul className="q-list">
                {n.recipes.map((r) => {
                  const s = costLabel(n, r);
                  return (
                    <li key={r.id}>
                      <button className="q-row" onClick={() => setOpen({ t: "cost", id: r.id })}>
                        <span>
                          <b>{r.name}</b>
                          <small>{s.note}</small>
                        </span>
                        {s.done ? (
                          <span className="n-amount">{s.text}</span>
                        ) : (
                          <span className="n-state" data-tone="warn">
                            {s.text}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </section>

      <Modal
        open={open?.t === "note"}
        onClose={close}
        className="n-dialog q-dialog"
        label="Nuevo apunte"
      >
        <div className="n-dialog-head">
          <h2>Nuevo apunte</h2>
          <CloseIcon onClick={close} />
        </div>
        <NoteForm n={n} onDone={close} />
      </Modal>
      <Modal
        open={open?.t === "new"}
        onClose={close}
        className="n-dialog q-dialog"
        label="Nueva receta"
      >
        <div className="n-dialog-head">
          <h2>Nueva receta</h2>
          <CloseIcon onClick={close} />
        </div>
        <RecipeEditor n={n} recipe={null} onDone={() => setOpen(null)} onCancel={close} />
      </Modal>
      <Modal
        open={open?.t === "recipe" && Boolean(recipe)}
        onClose={close}
        className="n-dialog q-dialog"
        label={recipe ? `Receta: ${recipe.name}` : "Receta"}
      >
        {recipe && open?.t === "recipe" && (
          <>
            <div className="n-dialog-head">
              <h2>{open.edit ? `Nueva versión de ${recipe.name}` : recipe.name}</h2>
              <CloseIcon onClick={close} />
            </div>
            {open.edit ? (
              <RecipeEditor
                n={n}
                recipe={recipe}
                onDone={(id) => setOpen({ t: "recipe", id, edit: false })}
                onCancel={() => setOpen({ t: "recipe", id: recipe.id, edit: false })}
              />
            ) : (
              <>
                <RecipeRead recipe={recipe} />
                <div className="q-actions">
                  <button
                    className="n-button"
                    onClick={() => setOpen({ t: "recipe", id: recipe.id, edit: true })}
                  >
                    Editar nueva versión
                  </button>
                  {perms.costs && (
                    <button
                      className="i-quiet"
                      onClick={() => {
                        setTab("costos");
                        setOpen({ t: "cost", id: recipe.id });
                      }}
                    >
                      Ver costo estimado
                    </button>
                  )}
                </div>
              </>
            )}
          </>
        )}
      </Modal>
      <Modal
        open={open?.t === "cost" && Boolean(recipe)}
        onClose={close}
        className="n-dialog q-dialog"
        label={recipe ? `Costos: ${recipe.name}` : "Costos"}
      >
        {recipe && (
          <>
            <div className="n-dialog-head">
              <h2>{recipe.name} · costo</h2>
              <CloseIcon onClick={close} />
            </div>
            <CostBlock n={n} recipe={recipe} perms={perms} />
          </>
        )}
      </Modal>
    </div>
  );
}
