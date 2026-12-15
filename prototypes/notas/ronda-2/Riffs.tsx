import { useState, type ReactNode } from "react";
import { Modal } from "../../gastos/parts";
import type { Notas, Recipe } from "../data";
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
  type Perms,
  type VariantProps,
} from "../parts";

// Round 2: four riffs on Panel (index on the left, detail beside it). Same domain, same parts; they move
// where Costo lives (beside the recipe / a queue / a column / pinned) and when the detail exists (always / on demand).
type Mode = "read" | "cost" | "edit";
type Sel =
  | { t: "new-note" }
  | { t: "new-recipe" }
  | { t: "note"; id: string }
  | { t: "recipe"; id: string; mode: Mode };
type Filter = "all" | "recipes" | "notes";
type SetSel = (s: Sel) => void;

function useFind(n: Notas) {
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const match = (s: string) => s.toLowerCase().includes(q.trim().toLowerCase());
  return {
    filter,
    setFilter,
    q,
    setQ,
    recipes: n.recipes.filter((r) => match(r.name) || r.lines.some((l) => match(l.name))),
    notes: n.notes.filter((x) => match(x.title) || match(x.body)),
    showR: filter !== "notes",
    showN: filter !== "recipes",
  };
}
type Find = ReturnType<typeof useFind>;

function Create({ setSel }: { setSel: SetSel }) {
  return (
    <Head>
      <button className="n-button" onClick={() => setSel({ t: "new-note" })}>
        Nuevo apunte
      </button>
      <button className="n-button" onClick={() => setSel({ t: "new-recipe" })}>
        Nueva receta
      </button>
    </Head>
  );
}

function Tools({ f }: { f: Find }) {
  return (
    <div className="q-tools">
      <div className="n-filter" role="group" aria-label="Mostrar">
        {(
          [
            ["all", "Todo"],
            ["recipes", "Recetas"],
            ["notes", "Apuntes"],
          ] as const
        ).map(([id, label]) => (
          <button key={id} aria-pressed={f.filter === id} onClick={() => f.setFilter(id)}>
            {label}
          </button>
        ))}
      </div>
      <input
        className="i-in i-search"
        type="search"
        aria-label="Buscar"
        placeholder="Buscar"
        value={f.q}
        onChange={(e) => f.setQ(e.target.value)}
      />
    </div>
  );
}

function Section({
  title,
  count,
  children,
}: {
  title: string;
  count: number;
  children: ReactNode;
}) {
  return (
    <section className="n-section">
      <header className="n-section-head">
        <h2>{title}</h2>
        <span className="n-count">{count}</span>
      </header>
      {children}
    </section>
  );
}

function RecipeRow({
  r,
  active,
  onPick,
  small,
  end,
}: {
  r: Recipe;
  active: boolean;
  onPick: () => void;
  small?: string;
  end?: ReactNode;
}) {
  return (
    <li>
      <button className="q-row" aria-pressed={active} onClick={onPick}>
        <span>
          <b>{r.name}</b>
          <small>{small ?? `v${r.version} · ${yieldText(r)}`}</small>
        </span>
        {end}
      </button>
    </li>
  );
}

function StateBadge({ n, r, perms }: { n: Notas; r: Recipe; perms: Perms }) {
  if (!perms.costs) return null;
  const s = costLabel(n, r);
  return (
    <span className="n-state" data-tone={s.done ? "ok" : "warn"}>
      {s.done ? "Costo completo" : "Costo incompleto"}
    </span>
  );
}

function NoteList({ f, sel, setSel }: { f: Find; sel: Sel; setSel: SetSel }) {
  if (!f.showN) return null;
  return (
    <Section title="Apuntes" count={f.notes.length}>
      {f.notes.length === 0 && (
        <p className="i-empty">{f.q ? "Ningún apunte coincide." : "Aún no hay apuntes."}</p>
      )}
      <ul className="q-list">
        {f.notes.map((x) => (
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
    </Section>
  );
}

function RecipeList({
  n,
  f,
  perms,
  sel,
  setSel,
  badge = true,
  mode = "read",
}: {
  n: Notas;
  f: Find;
  perms: Perms;
  sel: Sel;
  setSel: SetSel;
  badge?: boolean;
  mode?: Mode;
}) {
  if (!f.showR) return null;
  return (
    <Section title="Recetas" count={f.recipes.length}>
      {f.recipes.length === 0 && (
        <p className="i-empty">{f.q ? "Ninguna receta coincide." : "Aún no hay recetas."}</p>
      )}
      <ul className="q-list">
        {f.recipes.map((r) => (
          <RecipeRow
            key={r.id}
            r={r}
            active={sel.t === "recipe" && sel.id === r.id}
            onPick={() => setSel({ t: "recipe", id: r.id, mode })}
            end={badge && <StateBadge n={n} r={r} perms={perms} />}
          />
        ))}
      </ul>
    </Section>
  );
}

// New note, new recipe, or one apunte: identical in every riff.
function Compose({ n, sel, setSel }: { n: Notas; sel: Sel; setSel: SetSel }) {
  const note = sel.t === "note" ? n.notes.find((x) => x.id === sel.id) : undefined;
  if (sel.t === "new-note")
    return (
      <>
        <h2 className="q-side-title">Nuevo apunte</h2>
        <NoteForm n={n} />
      </>
    );
  if (sel.t === "new-recipe")
    return (
      <>
        <h2 className="q-side-title">Nueva receta</h2>
        <RecipeEditor
          n={n}
          recipe={null}
          onDone={(id) => setSel({ t: "recipe", id, mode: "read" })}
          onCancel={() => setSel({ t: "new-note" })}
        />
      </>
    );
  if (!note) return null;
  return (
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
  );
}

function Editor({ n, recipe, setSel }: { n: Notas; recipe: Recipe; setSel: SetSel }) {
  return (
    <RecipeEditor
      n={n}
      recipe={recipe}
      onDone={(id) => setSel({ t: "recipe", id, mode: "read" })}
      onCancel={() => setSel({ t: "recipe", id: recipe.id, mode: "read" })}
    />
  );
}

// Receta | Costo toggle + edit: the Panel recipe detail, reused by Cola and Tabla.
function RecipePanel({
  n,
  perms,
  sel,
  setSel,
}: {
  n: Notas;
  perms: Perms;
  sel: Extract<Sel, { t: "recipe" }>;
  setSel: SetSel;
}) {
  const recipe = n.recipes.find((r) => r.id === sel.id);
  if (!recipe) return null;
  return (
    <>
      <header className="q-side-head">
        <div>
          <p className="n-eyebrow">Receta</p>
          <h2>{sel.mode === "edit" ? `Nueva versión: ${recipe.name}` : recipe.name}</h2>
        </div>
      </header>
      {sel.mode !== "edit" && (
        <div className="q-modebar">
          <div className="n-filter q-mode" role="group" aria-label="Vista de la receta">
            <button
              aria-pressed={sel.mode === "read"}
              onClick={() => setSel({ ...sel, mode: "read" })}
            >
              Receta
            </button>
            <button
              aria-pressed={sel.mode === "cost"}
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
      {sel.mode === "read" && <RecipeRead recipe={recipe} />}
      {sel.mode === "cost" && <CostBlock n={n} recipe={recipe} perms={perms} />}
      {sel.mode === "edit" && <Editor n={n} recipe={recipe} setSel={setSel} />}
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------
// 1 · Columnas — receta y costo lado a lado: Costo no es un modo, está siempre al lado.
export function Columnas({ n, perms }: VariantProps) {
  const [sel, setSel] = useState<Sel>({ t: "new-note" });
  const f = useFind(n);
  if (!perms.notes) return <Blocked />;
  const recipe = sel.t === "recipe" ? n.recipes.find((r) => r.id === sel.id) : undefined;
  const cols = recipe ? (perms.costs ? 3 : 2) : 2;
  return (
    <div className="n-page q-cols" data-cols={cols}>
      <Create setSel={setSel} />
      <div className="q-colgrid">
        <div className="q-main">
          <OfflineStrip n={n} />
          <Tools f={f} />
          <RecipeList n={n} f={f} perms={perms} sel={sel} setSel={setSel} badge={false} />
          <NoteList f={f} sel={sel} setSel={setSel} />
        </div>
        <aside className="q-side q-mid" aria-label="Detalle">
          {recipe && sel.t === "recipe" ? (
            <>
              <header className="q-side-head">
                <div>
                  <p className="n-eyebrow">Receta</p>
                  <h2>{sel.mode === "edit" ? `Nueva versión: ${recipe.name}` : recipe.name}</h2>
                </div>
                {sel.mode !== "edit" && (
                  <button className="i-quiet" onClick={() => setSel({ ...sel, mode: "edit" })}>
                    Editar nueva versión
                  </button>
                )}
              </header>
              {sel.mode === "edit" ? (
                <Editor n={n} recipe={recipe} setSel={setSel} />
              ) : (
                <RecipeRead recipe={recipe} />
              )}
            </>
          ) : (
            <Compose n={n} sel={sel} setSel={setSel} />
          )}
        </aside>
        {recipe && (
          <aside className="q-side q-end" aria-label="Costo">
            <h2 className="q-side-title">Costo</h2>
            <CostBlock n={n} recipe={recipe} perms={perms} />
          </aside>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------
// 2 · Cola — el índice se ordena por lo que falta: «Por costear» arriba, «Listas» con su total; abrir una
// receta incompleta cae directo en Costo.
export function Cola({ n, perms }: VariantProps) {
  const [sel, setSel] = useState<Sel>({ t: "new-note" });
  const f = useFind(n);
  if (!perms.notes) return <Blocked />;
  const rows = f.recipes.map((r) => ({ r, s: costLabel(n, r) }));
  const todo = rows.filter(({ s }) => !s.done);
  const done = rows.filter(({ s }) => s.done);
  const pick = (r: Recipe, s: ReturnType<typeof costLabel>) =>
    setSel({ t: "recipe", id: r.id, mode: s.done ? "read" : "cost" });
  const active = (r: Recipe) => sel.t === "recipe" && sel.id === r.id;
  return (
    <div className="n-page q-panel">
      <Create setSel={setSel} />
      <div className="q-duo">
        <div className="q-main">
          <OfflineStrip n={n} />
          <Tools f={f} />
          {f.showR && !perms.costs && (
            <RecipeList n={n} f={f} perms={perms} sel={sel} setSel={setSel} />
          )}
          {f.showR && perms.costs && (
            <>
              <Section title="Por costear" count={todo.length}>
                {todo.length === 0 && (
                  <p className="i-empty">
                    {f.q ? "Ninguna receta coincide." : "Todas tienen costo completo."}
                  </p>
                )}
                <ul className="q-list">
                  {todo.map(({ r, s }) => (
                    <RecipeRow
                      key={r.id}
                      r={r}
                      active={active(r)}
                      onPick={() => pick(r, s)}
                      small={s.note}
                      end={
                        <span className="n-state" data-tone="warn">
                          Incompleta
                        </span>
                      }
                    />
                  ))}
                </ul>
              </Section>
              <Section title="Con costo" count={done.length}>
                {done.length === 0 && <p className="i-empty">Ninguna receta con costo completo.</p>}
                <ul className="q-list">
                  {done.map(({ r, s }) => (
                    <RecipeRow
                      key={r.id}
                      r={r}
                      active={active(r)}
                      onPick={() => pick(r, s)}
                      end={<span className="n-amount">{s.text}</span>}
                    />
                  ))}
                </ul>
              </Section>
            </>
          )}
          <NoteList f={f} sel={sel} setSel={setSel} />
        </div>
        <aside className="q-side" aria-label="Detalle">
          {sel.t === "recipe" ? (
            <RecipePanel n={n} perms={perms} sel={sel} setSel={setSel} />
          ) : (
            <Compose n={n} sel={sel} setSel={setSel} />
          )}
        </aside>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------
// 3 · Tabla — el índice usa todo el ancho y lleva el costo como columna (se comparan recetas de un vistazo);
// el detalle es un cajón que solo existe cuando lo pides.
export function Tabla({ n, perms }: VariantProps) {
  const [sel, setSel] = useState<Sel>({ t: "new-note" });
  const [open, setOpen] = useState(false);
  const f = useFind(n);
  if (!perms.notes) return <Blocked />;
  const show: SetSel = (s) => {
    setSel(s);
    setOpen(true);
  };
  const cls = perms.costs ? "q-trow" : "q-trow q-trow-bare";
  return (
    <div className="n-page q-tabla">
      <Create setSel={show} />
      <OfflineStrip n={n} />
      <Tools f={f} />
      {f.showR && (
        <Section title="Recetas" count={f.recipes.length}>
          {f.recipes.length === 0 && (
            <p className="i-empty">{f.q ? "Ninguna receta coincide." : "Aún no hay recetas."}</p>
          )}
          {f.recipes.length > 0 && (
            <ul className="q-list">
              <li className={`${cls} q-thead`} aria-hidden="true">
                <span>Receta</span>
                <span>Rinde</span>
                <span>Ingredientes</span>
                {perms.costs && <span>Costo estimado</span>}
              </li>
              {f.recipes.map((r) => {
                const s = perms.costs ? costLabel(n, r) : null;
                return (
                  <li key={r.id}>
                    <button
                      className={`q-row ${cls}`}
                      aria-pressed={open && sel.t === "recipe" && sel.id === r.id}
                      onClick={() =>
                        show({ t: "recipe", id: r.id, mode: s && !s.done ? "cost" : "read" })
                      }
                    >
                      <span>
                        <b>{r.name}</b>
                        <small>v{r.version}</small>
                      </span>
                      <span>{r.yieldQty ? `${r.yieldQty} ${r.yieldUnit}` : "—"}</span>
                      <span>{r.lines.length}</span>
                      {s &&
                        (s.done ? (
                          <span className="n-amount">{s.text}</span>
                        ) : (
                          <span className="n-state" data-tone="warn">
                            Incompleto
                          </span>
                        ))}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Section>
      )}
      <NoteList f={f} sel={open ? sel : { t: "new-note" }} setSel={show} />
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        className="n-drawer q-sheet"
        label="Detalle"
      >
        <div className="q-sheet-in">
          <div className="q-sheet-close">
            <CloseIcon onClick={() => setOpen(false)} />
          </div>
          {sel.t === "recipe" ? (
            <RecipePanel n={n} perms={perms} sel={sel} setSel={show} />
          ) : (
            <Compose n={n} sel={sel} setSel={show} />
          )}
        </div>
      </Modal>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------
// 4 · Hoja — sin modos: receta y costo apilados en una sola hoja; el total estimado queda fijo arriba.
export function Hoja({ n, perms }: VariantProps) {
  const [sel, setSel] = useState<Sel>({ t: "new-note" });
  const f = useFind(n);
  if (!perms.notes) return <Blocked />;
  const recipe = sel.t === "recipe" ? n.recipes.find((r) => r.id === sel.id) : undefined;
  const s = recipe && perms.costs ? costLabel(n, recipe) : null;
  return (
    <div className="n-page q-panel q-hoja">
      <Create setSel={setSel} />
      <div className="q-duo">
        <div className="q-main">
          <OfflineStrip n={n} />
          <Tools f={f} />
          <RecipeList n={n} f={f} perms={perms} sel={sel} setSel={setSel} />
          <NoteList f={f} sel={sel} setSel={setSel} />
        </div>
        <aside className="q-side" aria-label="Detalle">
          {recipe && sel.t === "recipe" ? (
            <>
              <header className="q-pin">
                <div>
                  <p className="n-eyebrow">Receta</p>
                  <h2>{sel.mode === "edit" ? `Nueva versión: ${recipe.name}` : recipe.name}</h2>
                </div>
                {s && sel.mode !== "edit" && (
                  <p className="q-pin-total" data-done={s.done || undefined}>
                    {s.done ? (
                      <>
                        <b className="n-amount">{s.text}</b>
                        <small>Elaboración estimada</small>
                      </>
                    ) : (
                      <>
                        <span className="n-state" data-tone="warn">
                          Incompleta
                        </span>
                        <small>{s.note}</small>
                      </>
                    )}
                  </p>
                )}
              </header>
              {sel.mode === "edit" ? (
                <Editor n={n} recipe={recipe} setSel={setSel} />
              ) : (
                <>
                  <RecipeRead recipe={recipe} />
                  <h3 className="q-h3">Costo</h3>
                  <CostBlock n={n} recipe={recipe} perms={perms} />
                  <div className="q-actions">
                    <button className="i-quiet" onClick={() => setSel({ ...sel, mode: "edit" })}>
                      Editar nueva versión
                    </button>
                  </div>
                </>
              )}
            </>
          ) : (
            <Compose n={n} sel={sel} setSel={setSel} />
          )}
        </aside>
      </div>
    </div>
  );
}
