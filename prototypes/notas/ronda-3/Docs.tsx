import { useState } from "react";
import { sources, type Notas, type Recipe } from "../data";
import { norm, noteText, parseDoc, recipeText, templates, withIds, type Parsed } from "../doc";
import {
  Blocked,
  CostBlock,
  Head,
  OfflineStrip,
  RecipeRead,
  costLabel,
  need,
  yieldText,
  type Perms,
  type VariantProps,
} from "../parts";

// Round 3: Apuntes and Recetas merged into one kind of thing, a text document. A «---» header = metadata = it is
// a recipe. One index, one «Nueva nota». The recipe still saves as structured lines + versions (UI-only mapping).
type Sel = { t: "new"; nonce: number } | { t: "note"; id: string } | { t: "recipe"; id: string };
type Filter = "all" | "recipes" | "notes";
type Item = {
  key: string;
  kind: "recipe" | "note";
  title: string;
  sub: string;
  r?: Recipe;
  id: string;
};

function useIndex(n: Notas) {
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const m = (s: string) => s.toLowerCase().includes(q.trim().toLowerCase());
  const items: Item[] = [
    ...n.recipes
      .filter((r) => m(r.name) || r.lines.some((l) => m(l.name)))
      .map((r) => ({
        key: r.id,
        id: r.id,
        kind: "recipe" as const,
        title: r.name,
        sub: `v${r.version} · ${yieldText(r)}`,
        r,
      })),
    ...n.notes
      .filter((x) => m(x.title) || m(x.body))
      .map((x) => ({ key: x.id, id: x.id, kind: "note" as const, title: x.title, sub: x.body })),
  ].filter((i) => filter === "all" || (filter === "recipes") === (i.kind === "recipe"));
  return { filter, setFilter, q, setQ, items };
}
type Index = ReturnType<typeof useIndex>;

function Create({ onNew }: { onNew: () => void }) {
  return (
    <Head>
      <button className="n-button" onClick={onNew}>
        Nueva nota
      </button>
    </Head>
  );
}

function List({
  n,
  ix,
  sel,
  perms,
  onPick,
}: {
  n: Notas;
  ix: Index;
  sel: Sel;
  perms: Perms;
  onPick: (s: Sel) => void;
}) {
  return (
    <>
      <div className="q-tools">
        <div className="n-filter" role="group" aria-label="Mostrar">
          {(
            [
              ["all", "Todo"],
              ["recipes", "Con encabezado"],
              ["notes", "Texto"],
            ] as const
          ).map(([id, label]) => (
            <button key={id} aria-pressed={ix.filter === id} onClick={() => ix.setFilter(id)}>
              {label}
            </button>
          ))}
        </div>
        <input
          className="i-in i-search"
          type="search"
          aria-label="Buscar"
          placeholder="Buscar"
          value={ix.q}
          onChange={(e) => ix.setQ(e.target.value)}
        />
      </div>
      {ix.items.length === 0 && (
        <p className="i-empty">{ix.q ? "Nada coincide." : "Aún no hay notas."}</p>
      )}
      <ul className="q-list">
        {ix.items.map((i) => {
          const s = i.r && perms.costs ? costLabel(n, i.r) : null;
          return (
            <li key={i.key}>
              <button
                className="q-row"
                aria-pressed={sel.t !== "new" && sel.id === i.id}
                onClick={() => onPick({ t: i.kind, id: i.id })}
              >
                <span>
                  <b>{i.title}</b>
                  <small className="q-clip">{i.sub}</small>
                </span>
                {s && (
                  <span className="n-state" data-tone={s.done ? "ok" : "warn"}>
                    {s.done ? s.text : "Incompleta"}
                  </span>
                )}
                <span className="q-kind">{i.kind === "recipe" ? "Receta" : "Apunte"}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function parsedRecipe(p: Parsed, base: Recipe | null): Recipe | null {
  if (p.kind !== "recipe") return null;
  return { ...p.draft, id: base?.id ?? "new", version: (base?.version ?? 0) + 1 };
}

// The document in its source form + what saving it will do. Saving follows the parsed header, not the button used.
function DocEditor({
  n,
  perms,
  base,
  onSaved,
  live,
}: {
  n: Notas;
  perms: Perms;
  base: Recipe | null;
  onSaved: (id: string | null) => void;
  live?: boolean;
}) {
  const [text, setText] = useState(base ? recipeText(base) : templates.note);
  const [links, setLinks] = useState<Record<string, string | null>>(() =>
    Object.fromEntries((base?.lines ?? []).map((l) => [norm(l.name), l.item])),
  );
  const [tried, setTried] = useState(false);
  const p = parseDoc(text, base, links);
  const preview = parsedRecipe(p, base);
  const blocked = p.errors.length > 0;
  const next = (base?.version ?? 0) + 1;
  function save() {
    setTried(true);
    if (blocked || !n.online) return;
    if (p.kind === "recipe") onSaved(n.saveRecipe(withIds(p.draft)));
    else {
      n.addNote(p.title, p.body);
      onSaved(null);
    }
  }
  return (
    <div className="q-doc">
      {!base && (
        <div className="q-tpl">
          <span className="q-sub">Empezar con</span>
          <button className="i-quiet" onClick={() => setText(templates.note)}>
            Apunte
          </button>
          <button className="i-quiet" onClick={() => setText(templates.recipe)}>
            Receta
          </button>
        </div>
      )}
      <textarea
        className="i-in q-code"
        aria-label="Texto de la nota"
        spellCheck={false}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      {(tried || live) && p.errors.length > 0 && (
        <ul className="q-errs" role="alert">
          {p.errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
      {p.kind === "recipe" && p.draft.lines.length > 0 && (
        <fieldset className="q-fieldset">
          <legend className="i-label">Vínculo con Inventario (opcional, se elige a mano)</legend>
          {p.draft.lines.map((l) => (
            <label className="q-link" key={l.id}>
              <span>{l.name}</span>
              <select
                className="i-in"
                value={l.item ?? ""}
                onChange={(e) =>
                  setLinks((m) => ({ ...m, [norm(l.name)]: e.target.value || null }))
                }
              >
                <option value="">Sin vincular</option>
                {sources.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </fieldset>
      )}
      <div className="q-actions">
        <button className="n-primary" onClick={save} disabled={!n.online}>
          {p.kind === "recipe" ? `Guardar como v${next}` : "Guardar apunte"}
        </button>
        <span className="n-help">
          {!n.online
            ? need.offline
            : p.kind === "recipe"
              ? "Se guarda como receta; las versiones anteriores se conservan."
              : "Sin encabezado: es un apunte. No se edita ni se borra después."}
        </span>
      </div>
      {live && preview && !blocked && (
        <div className="q-live">
          <h3 className="q-h3">Vista previa</h3>
          <RecipeRead recipe={preview} />
          <h3 className="q-h3">Costo</h3>
          <CostBlock n={n} recipe={preview} perms={perms} />
        </div>
      )}
      {live && p.kind === "note" && !blocked && (
        <div className="q-live">
          <h3 className="q-h3">Vista previa</h3>
          <h4 className="q-side-title">{p.title}</h4>
          <p className="q-note-body">{p.body}</p>
        </div>
      )}
    </div>
  );
}

function Meta({ items }: { items: [string, string][] }) {
  return (
    <dl className="q-meta">
      {items.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function openOf(n: Notas, sel: Sel) {
  return {
    recipe: sel.t === "recipe" ? n.recipes.find((r) => r.id === sel.id) : undefined,
    note: sel.t === "note" ? n.notes.find((x) => x.id === sel.id) : undefined,
  };
}

// ---------------------------------------------------------------------------------------------------------
// 1 · Archivo — leer es ver el documento hecho (metadatos + texto + costo); «Texto» muestra el original.
// Editar una receta abre el texto; los apuntes solo se leen.
export function Archivo({ n, perms }: VariantProps) {
  const [sel, setSel] = useState<Sel>({ t: "new", nonce: 0 });
  const [src, setSrc] = useState(false);
  const [editing, setEditing] = useState(false);
  const ix = useIndex(n);
  if (!perms.notes) return <Blocked />;
  const { recipe, note } = openOf(n, sel);
  const pick = (s: Sel) => {
    setSel(s);
    setSrc(false);
    setEditing(false);
  };
  return (
    <div className="n-page q-panel">
      <Create onNew={() => pick({ t: "new", nonce: Date.now() })} />
      <div className="q-duo">
        <div className="q-main">
          <OfflineStrip n={n} />
          <List n={n} ix={ix} sel={sel} perms={perms} onPick={pick} />
        </div>
        <aside className="q-side" aria-label="Detalle">
          {sel.t === "new" && (
            <>
              <h2 className="q-side-title">Nueva nota</h2>
              <DocEditor
                key={sel.nonce}
                n={n}
                perms={perms}
                base={null}
                onSaved={(id) => pick(id ? { t: "recipe", id } : { t: "new", nonce: Date.now() })}
              />
            </>
          )}
          {note && (
            <>
              <header className="q-side-head">
                <div>
                  <p className="n-eyebrow">Apunte · {note.at}</p>
                  <h2>{note.title}</h2>
                </div>
                <button className="i-quiet" aria-pressed={src} onClick={() => setSrc(!src)}>
                  {src ? "Lectura" : "Texto"}
                </button>
              </header>
              {src ? (
                <pre className="q-src">{noteText(note)}</pre>
              ) : (
                <p className="q-note-body">{note.body}</p>
              )}
              <p className="n-help">Los apuntes no se editan ni se borran.</p>
            </>
          )}
          {recipe && (
            <>
              <header className="q-side-head">
                <div>
                  <p className="n-eyebrow">Receta</p>
                  <h2>{recipe.name}</h2>
                </div>
                {!editing && (
                  <div className="q-toggle">
                    <button className="i-quiet" aria-pressed={src} onClick={() => setSrc(!src)}>
                      {src ? "Lectura" : "Texto"}
                    </button>
                    <button className="i-quiet" onClick={() => setEditing(true)}>
                      Editar nueva versión
                    </button>
                  </div>
                )}
              </header>
              {editing ? (
                <DocEditor
                  key={recipe.id + recipe.version}
                  n={n}
                  perms={perms}
                  base={recipe}
                  onSaved={(id) => pick({ t: "recipe", id: id ?? recipe.id })}
                />
              ) : src ? (
                <pre className="q-src">{recipeText(recipe)}</pre>
              ) : (
                <>
                  <Meta
                    items={[
                      ["tipo", "receta"],
                      ["versión", String(recipe.version)],
                      ["rinde", recipe.yieldQty ? `${recipe.yieldQty} ${recipe.yieldUnit}` : "—"],
                    ]}
                  />
                  <RecipeRead recipe={recipe} />
                  <h3 className="q-h3">Costo</h3>
                  <CostBlock n={n} recipe={recipe} perms={perms} />
                </>
              )}
            </>
          )}
        </aside>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------
// 2 · En vivo — siempre texto: índice | editor | vista previa con costo que se actualiza al escribir.
// Un apunte o una receta guardados se abren como texto en el editor (apunte: solo lectura).
export function EnVivo({ n, perms }: VariantProps) {
  const [sel, setSel] = useState<Sel>({ t: "new", nonce: 0 });
  const ix = useIndex(n);
  if (!perms.notes) return <Blocked />;
  const { recipe, note } = openOf(n, sel);
  const fresh = () => setSel({ t: "new", nonce: Date.now() });
  return (
    <div className="n-page q-cols" data-cols="2">
      <Create onNew={fresh} />
      <div className="q-colgrid">
        <div className="q-main">
          <OfflineStrip n={n} />
          <List n={n} ix={ix} sel={sel} perms={perms} onPick={setSel} />
        </div>
        <aside className="q-side q-mid" aria-label="Documento">
          {sel.t === "new" && (
            <DocEditor
              key={sel.nonce}
              n={n}
              perms={perms}
              base={null}
              live
              onSaved={(id) => (id ? setSel({ t: "recipe", id }) : fresh())}
            />
          )}
          {recipe && (
            <DocEditor
              key={recipe.id + recipe.version}
              n={n}
              perms={perms}
              base={recipe}
              live
              onSaved={(id) => setSel({ t: "recipe", id: id ?? recipe.id })}
            />
          )}
          {note && (
            <>
              <header className="q-side-head">
                <div>
                  <p className="n-eyebrow">Apunte · {note.at}</p>
                  <h2>{note.title}</h2>
                </div>
                <button className="i-quiet" onClick={fresh}>
                  Nueva nota
                </button>
              </header>
              <pre className="q-src">{noteText(note)}</pre>
              <p className="n-help">Los apuntes no se editan ni se borran.</p>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
