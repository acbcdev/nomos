import { useState, type FormEvent, type ReactNode } from "react";
import { Plus, X } from "lucide-react";
import { displayIngredientCost } from "@/notes/recipe-costs";
import { Modal } from "../gastos/parts";
import {
  NAME,
  fmt,
  sources,
  uid,
  unitsList,
  type Line,
  type Note,
  type Notas,
  type Recipe,
} from "./data";
import {
  Blocked,
  CloseIcon,
  Field,
  Head,
  OfflineStrip,
  need,
  unitName,
  yieldText,
  type Perms,
  type VariantProps,
} from "./parts";

// Round 3b: Apuntes and Recetas are ONE thing, a nota. A nota is a title and a text; «Añadir ingredientes» turns it
// into a recipe (versions, Inventario links, cost). No syntax to learn, no panes, cost lives on the ingredient line.
// UI-only merge: storage stays as production has it (apunte = title + body, recipe = structured lines + versions).
type Item = { key: string; kind: "recipe" | "note"; title: string; recipe?: Recipe; note?: Note };
type View =
  | { t: "new"; title: string; nonce: number }
  | { t: "item"; kind: "recipe" | "note"; id: string; edit?: boolean };

function itemsOf(n: Notas, q: string): Item[] {
  const m = (s: string) => s.toLowerCase().includes(q.trim().toLowerCase());
  return [
    ...n.recipes
      .filter((r) => m(r.name) || r.lines.some((l) => m(l.name)))
      .map((r) => ({ key: r.id, kind: "recipe" as const, title: r.name, recipe: r })),
    ...n.notes
      .filter((x) => m(x.title) || m(x.body))
      .map((x) => ({ key: x.id, kind: "note" as const, title: x.title, note: x })),
  ];
}

const blank = (): Line => ({ id: uid("l"), name: "", quantity: "", unit: "g", item: null });
const num = (v: string) => Number(v.replace(",", "."));

// ---- cost on the ingredient line ----

function CostCell({
  n,
  line,
  source,
  amount,
}: {
  n: Notas;
  line: Line;
  source: string | null;
  amount: bigint | null;
}) {
  const [open, setOpen] = useState(false);
  const manual = n.manual[line.id] ?? "";
  if (open)
    return (
      <input
        autoFocus
        className="i-in q-price"
        inputMode="decimal"
        autoComplete="off"
        aria-label={`Precio por ${unitName(line.unit)} de ${line.name}`}
        placeholder={`Precio por ${unitName(line.unit)}`}
        value={manual}
        onChange={(e) => n.setManual(line.id, e.target.value)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), setOpen(false))}
      />
    );
  return (
    <button type="button" className="q-cost-btn" onClick={() => setOpen(true)}>
      {amount !== null ? (
        <>
          <span className="n-amount">{fmt(amount)}</span>
          <small>
            {manual.trim() ? "Precio manual" : source?.startsWith("Última") ? "Última compra" : ""}
          </small>
        </>
      ) : (
        <span className="n-state" data-tone="warn">
          Poner precio
        </span>
      )}
    </button>
  );
}

function Extras({ n, recipe }: { n: Notas; recipe: Recipe }) {
  const extras = n.extras[recipe.id] ?? [];
  const setExtra = (id: string, p: Partial<(typeof extras)[number]>) =>
    n.setExtras(
      recipe.id,
      extras.map((e) => (e.id === id ? { ...e, ...p } : e)),
    );
  return (
    <>
      {extras.map((e) => (
        <div className="q-xrow" key={e.id}>
          <input
            className="i-in"
            aria-label="Concepto del adicional"
            placeholder="Adicional (empaque, gas…)"
            value={e.concept}
            onChange={(ev) => setExtra(e.id, { concept: ev.target.value })}
          />
          <input
            className="i-in"
            aria-label="Importe del adicional"
            inputMode="decimal"
            placeholder="Importe"
            value={e.amount}
            onChange={(ev) => setExtra(e.id, { amount: ev.target.value })}
          />
          <button
            type="button"
            className="n-icon"
            aria-label="Quitar adicional"
            onClick={() =>
              n.setExtras(
                recipe.id,
                extras.filter((x) => x.id !== e.id),
              )
            }
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      ))}
      <button
        type="button"
        className="i-quiet q-add"
        onClick={() =>
          n.setExtras(recipe.id, [...extras, { id: uid("x"), concept: "", amount: "" }])
        }
      >
        <Plus size={14} aria-hidden="true" /> Costo adicional
      </button>
    </>
  );
}

function CostFoot({ n, recipe }: { n: Notas; recipe: Recipe }) {
  const c = n.cost(recipe);
  return (
    <div className="q-foot">
      <Extras n={n} recipe={recipe} />
      <p className="q-total" data-done={c.total !== null || undefined}>
        {c.total === null ? (
          <>
            <span className="n-state" data-tone="warn">
              Estimación incompleta
            </span>
            <small>
              {c.missing > 0
                ? `Falta precio en ${c.missing} ${c.missing === 1 ? "ingrediente" : "ingredientes"}. Toca «Poner precio» o vincúlalo a Inventario.`
                : "Revisa el importe de los adicionales."}
            </small>
          </>
        ) : (
          <>
            <span>Elaboración estimada</span>
            <b className="n-amount">{fmt(c.total)}</b>
          </>
        )}
      </p>
      <p className="n-help">
        Estimación de ingredientes y adicionales, no el costo real ni la ganancia. Los precios
        manuales y adicionales no se guardan.
        {!recipe.yieldQty && " Sin rendimiento no se puede dividir por unidad."}
      </p>
    </div>
  );
}

// ---- one nota, read ----

export function NotaRead({
  n,
  perms,
  item,
  onEdit,
}: {
  n: Notas;
  perms: Perms;
  item: Item;
  onEdit: () => void;
}) {
  const { recipe, note } = item;
  if (note)
    return (
      <>
        <h2 className="q-side-title">{note.title}</h2>
        <p className="q-note-body">{note.body}</p>
        <p className="n-help">{note.at} · Los apuntes no se editan ni se borran.</p>
      </>
    );
  if (!recipe) return null;
  const c = perms.costs ? n.cost(recipe) : null;
  return (
    <>
      <div className="q-read-head">
        <div>
          <h2 className="q-side-title">{recipe.name}</h2>
          <p className="q-sub">
            {yieldText(recipe)} · v{recipe.version}
          </p>
        </div>
        <button className="i-quiet" onClick={onEdit}>
          Editar nueva versión
        </button>
      </div>
      {recipe.description && <p className="q-desc">{recipe.description}</p>}
      <ul className="q-il q-il-read" data-costs={c ? "" : undefined}>
        {recipe.lines.map((l, i) => (
          <li key={l.id}>
            <span className="n-amount">
              {l.quantity} {unitName(l.unit)}
            </span>
            <span>
              {l.name}
              {l.item && <small>Vinculado a Inventario</small>}
            </span>
            {c && (
              <CostCell
                n={n}
                line={l}
                source={c.lines[i].source}
                amount={c.lines[i].costMinor ? displayIngredientCost(c.lines[i].costMinor) : null}
              />
            )}
          </li>
        ))}
      </ul>
      {perms.costs ? <CostFoot n={n} recipe={recipe} /> : <p className="n-help">{need.costs}</p>}
      <p className="n-help">Las versiones anteriores se conservan.</p>
    </>
  );
}

// ---- one nota, write ----

export function NotaEditor({
  n,
  perms,
  base,
  title: initialTitle = "",
  focus,
  onSaved,
  onCancel,
}: {
  n: Notas;
  perms: Perms;
  base: Recipe | null;
  title?: string;
  focus?: boolean;
  onSaved: (id: string | null) => void;
  onCancel?: () => void;
}) {
  const [title, setTitle] = useState(base?.name ?? initialTitle);
  const [text, setText] = useState(base?.description ?? "");
  const [yieldQty, setYieldQty] = useState(base?.yieldQty ?? "");
  const [yieldUnit, setYieldUnit] = useState(base?.yieldUnit ?? "");
  const [lines, setLines] = useState<Line[] | null>(
    () => base?.lines.map((l) => ({ ...l })) ?? null,
  );
  const [tried, setTried] = useState(false);
  const patch = (id: string, p: Partial<Line>) =>
    setLines((list) => list && list.map((l) => (l.id === id ? { ...l, ...p } : l)));
  const lineBad = (l: Line) => !l.name.trim() || !(num(l.quantity) > 0) || !l.unit.trim();
  const yieldBad = Boolean((yieldQty || yieldUnit) && (!(num(yieldQty) > 0) || !yieldUnit.trim()));
  const bad =
    !title.trim() || (lines ? !lines.length || lines.some(lineBad) || yieldBad : !text.trim());
  const next = (base?.version ?? 0) + 1;
  const draftRecipe: Recipe = {
    id: base?.id ?? "nueva",
    version: next,
    name: title,
    description: text,
    yieldQty,
    yieldUnit,
    lines: lines ?? [],
  };
  const c = lines && perms.costs ? n.cost(draftRecipe) : null;
  function submit(event: FormEvent) {
    event.preventDefault();
    setTried(true);
    if (bad || !n.online) return;
    if (!lines) {
      n.addNote(title.trim(), text.trim());
      onSaved(null);
      return;
    }
    onSaved(
      n.saveRecipe({
        id: base?.id ?? null,
        name: title.trim(),
        description: text.trim(),
        yieldQty: yieldQty.trim(),
        yieldUnit: yieldQty.trim() ? yieldUnit.trim() : "",
        lines: lines.map((l) => ({ ...l, name: l.name.trim(), quantity: l.quantity.trim() })),
      }),
    );
  }
  return (
    <form className="i-form q-form" onSubmit={submit} noValidate>
      <Field label="Título" error={tried && !title.trim() ? "Escribe un título." : undefined}>
        <input
          className="i-in"
          maxLength={120}
          autoComplete="off"
          autoFocus={focus ?? !base}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </Field>
      <Field
        label="Texto"
        error={tried && !lines && !text.trim() ? "Escribe el texto." : undefined}
      >
        <textarea
          className="i-in q-area"
          maxLength={lines ? 2000 : 10000}
          rows={3}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </Field>
      {lines ? (
        <fieldset className="q-fieldset">
          <legend className="i-label">Ingredientes</legend>
          <datalist id="q-units">
            {unitsList.map((u) => (
              <option key={u} value={u} />
            ))}
          </datalist>
          <div className="i-grid2 q-yield">
            <Field
              label="Rinde (opcional)"
              error={
                tried && yieldBad && !(num(yieldQty) > 0) ? "Cantidad mayor que cero." : undefined
              }
            >
              <input
                className="i-in"
                inputMode="decimal"
                autoComplete="off"
                value={yieldQty}
                onChange={(e) => setYieldQty(e.target.value)}
              />
            </Field>
            <Field
              label="Unidad del resultado"
              error={tried && yieldBad && !yieldUnit.trim() ? "Falta la unidad." : undefined}
            >
              <input
                className="i-in"
                maxLength={20}
                autoComplete="off"
                placeholder="porciones, l, unidades…"
                value={yieldUnit}
                onChange={(e) => setYieldUnit(e.target.value)}
              />
            </Field>
          </div>
          <ul className="q-il q-il-edit" data-costs={c ? "" : undefined}>
            {lines.map((l, i) => (
              <li
                key={l.id}
                data-bad={tried && lineBad(l) ? "" : undefined}
                data-linked={l.item ? "" : undefined}
              >
                <span className="q-iq">
                  <input
                    className="i-in"
                    aria-label={`Cantidad del ingrediente ${i + 1}`}
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="Cant."
                    value={l.quantity}
                    onChange={(e) => patch(l.id, { quantity: e.target.value })}
                  />
                  <input
                    className="i-in"
                    aria-label={`Unidad del ingrediente ${i + 1}`}
                    list="q-units"
                    autoComplete="off"
                    placeholder="Unidad"
                    value={l.unit}
                    onChange={(e) => patch(l.id, { unit: e.target.value })}
                  />
                </span>
                <input
                  className="i-in"
                  aria-label={`Nombre del ingrediente ${i + 1}`}
                  autoComplete="off"
                  placeholder="Ingrediente"
                  value={l.name}
                  // typing a name clears the Inventario link, as in production
                  onChange={(e) => patch(l.id, { name: e.target.value, item: null })}
                />
                <button
                  type="button"
                  className="n-icon q-erm"
                  aria-label={`Quitar ingrediente ${i + 1}`}
                  onClick={() => setLines((list) => list && list.filter((x) => x.id !== l.id))}
                >
                  <X size={16} aria-hidden="true" />
                </button>
                <div className="q-il-foot">
                  <select
                    className="q-link-sel"
                    data-linked={l.item ? "" : undefined}
                    aria-label={`Inventario para el ingrediente ${i + 1}`}
                    value={l.item ?? ""}
                    onChange={(e) => patch(l.id, { item: e.target.value || null })}
                  >
                    <option value="">Vincular a Inventario (opcional)</option>
                    {sources.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  {c && (
                    <CostCell
                      n={n}
                      line={l}
                      source={c.lines[i]?.source ?? null}
                      amount={
                        c.lines[i]?.costMinor ? displayIngredientCost(c.lines[i].costMinor!) : null
                      }
                    />
                  )}
                </div>
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="i-quiet q-add"
            onClick={() => setLines((list) => [...(list ?? []), blank()])}
          >
            <Plus size={14} aria-hidden="true" /> Añadir ingrediente
          </button>
          {c && <CostFoot n={n} recipe={draftRecipe} />}
          {!perms.costs && <p className="n-help">{need.costs}</p>}
        </fieldset>
      ) : (
        <button type="button" className="i-quiet q-add" onClick={() => setLines([blank()])}>
          <Plus size={14} aria-hidden="true" /> Añadir ingredientes
        </button>
      )}
      <div className="q-actions">
        <button className="n-primary" type="submit" disabled={!n.online}>
          {lines ? (base ? `Guardar como v${next}` : "Guardar con ingredientes") : "Guardar apunte"}
        </button>
        {onCancel && (
          <button type="button" className="i-quiet" onClick={onCancel}>
            Cancelar
          </button>
        )}
      </div>
      <p className="n-help">
        {!n.online
          ? need.offline
          : lines
            ? "Con ingredientes es una receta: cada guardado crea una versión y conserva las anteriores. No registra producción."
            : "Sin ingredientes es un apunte: no se edita ni se borra después."}
      </p>
    </form>
  );
}

// ---- shared pieces for the variants ----

function Summary({ n, perms, item }: { n: Notas; perms: Perms; item: Item }) {
  if (item.note) return <small className="q-clip">{item.note.body}</small>;
  const r = item.recipe!;
  const c = perms.costs ? n.cost(r) : null;
  return (
    <small className="q-clip">
      {r.lines.length} ingredientes · {yieldText(r)}
      {c && (c.total !== null ? ` · ${fmt(c.total)}` : " · costo incompleto")}
    </small>
  );
}

function Detail({
  n,
  perms,
  view,
  setView,
  close,
  Read = NotaRead,
  plain,
}: {
  n: Notas;
  perms: Perms;
  view: View;
  setView: (v: View) => void;
  close: () => void;
  Read?: typeof NotaRead;
  plain?: boolean;
}) {
  const saved = (id: string | null) => (id ? setView({ t: "item", kind: "recipe", id }) : close());
  if (view.t === "new")
    return (
      <NotaEditor
        key={view.nonce}
        n={n}
        perms={perms}
        base={null}
        title={view.title}
        focus={view.nonce !== 0}
        onSaved={saved}
        onCancel={plain ? undefined : close}
      />
    );
  const item = itemOf(n, view);
  if (!item) return null;
  if (view.edit && item.recipe)
    return (
      <NotaEditor
        key={item.recipe.version}
        n={n}
        perms={perms}
        base={item.recipe}
        onSaved={saved}
        onCancel={() => setView({ ...view, edit: false })}
      />
    );
  return <Read n={n} perms={perms} item={item} onEdit={() => setView({ ...view, edit: true })} />;
}
function itemOf(n: Notas, v: Extract<View, { t: "item" }>): Item | undefined {
  const recipe = v.kind === "recipe" ? n.recipes.find((r) => r.id === v.id) : undefined;
  const note = v.kind === "note" ? n.notes.find((x) => x.id === v.id) : undefined;
  const title = recipe?.name ?? note?.title;
  return title ? { key: v.id, kind: v.kind, title, recipe, note } : undefined;
}
const fresh = (title = ""): View => ({ t: "new", title, nonce: Date.now() });
const open = (i: Item): View => ({ t: "item", kind: i.kind, id: i.key });

function Search({ q, setQ, big }: { q: string; setQ: (s: string) => void; big?: boolean }) {
  return (
    <input
      className={`i-in i-search ${big ? "q-bigsearch" : ""}`}
      type="search"
      aria-label="Buscar"
      placeholder={big ? "Busca o escribe un título para crear" : "Buscar"}
      value={q}
      onChange={(e) => setQ(e.target.value)}
    />
  );
}

function Rows({
  n,
  perms,
  items,
  onPick,
  lead,
}: {
  n: Notas;
  perms: Perms;
  items: Item[];
  onPick: (i: Item) => void;
  lead?: ReactNode;
}) {
  return (
    <ul className="q-list">
      {lead}
      {items.map((i) => (
        <li key={i.key}>
          <button className="q-row q-row-2" onClick={() => onPick(i)}>
            <span>
              <b>{i.title}</b>
              <Summary n={n} perms={perms} item={i} />
            </span>
            {i.note && <span className="n-count">{i.note.at}</span>}
          </button>
        </li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------------------------------------------------
// 1 · Página — una lista tranquila; abrir una nota es ir a su página (con «Volver»). Leer, editar y costear
// pasan en la misma página; el costo es una columna de los ingredientes.
export function Pagina({ n, perms }: VariantProps) {
  const [view, setView] = useState<View | null>(null);
  const [q, setQ] = useState("");
  if (!perms.notes) return <Blocked />;
  if (view)
    return (
      <div className="n-page q-pagina">
        <button className="i-quiet q-back" onClick={() => setView(null)}>
          ← {NAME}
        </button>
        <Detail n={n} perms={perms} view={view} setView={setView} close={() => setView(null)} />
      </div>
    );
  const items = itemsOf(n, q);
  return (
    <div className="n-page q-pagina">
      <Head>
        <button className="n-button" onClick={() => setView(fresh())}>
          Nueva nota
        </button>
      </Head>
      <OfflineStrip n={n} />
      <div className="q-tools">
        <Search q={q} setQ={setQ} />
      </div>
      {items.length === 0 && (
        <p className="i-empty">{q ? "Nada coincide." : "Aún no hay notas."}</p>
      )}
      <Rows n={n} perms={perms} items={items} onPick={(i) => setView(open(i))} />
    </div>
  );
}

function Card({
  n,
  perms,
  item: i,
  onPick,
  active,
}: {
  n: Notas;
  perms: Perms;
  item: Item;
  onPick: () => void;
  active?: boolean;
}) {
  const c = i.recipe && perms.costs ? n.cost(i.recipe) : null;
  return (
    <button className="q-card" aria-pressed={active} onClick={onPick}>
      <b>{i.title}</b>
      <span className="q-card-text">
        {i.note ? i.note.body : i.recipe!.description || yieldText(i.recipe!)}
      </span>
      {i.recipe && (
        <span className="q-card-foot">
          <span>{i.recipe.lines.length} ingredientes</span>
          {c && (
            <span className="n-state" data-tone={c.total !== null ? "ok" : "warn"}>
              {c.total !== null ? fmt(c.total) : "Incompleta"}
            </span>
          )}
        </span>
      )}
    </button>
  );
}

// ---------------------------------------------------------------------------------------------------------
// 2 · Tarjetas — captura primero: un campo «Escribe una nota…» arriba que se abre en el sitio; debajo, tarjetas.
// Una tarjeta con ingredientes enseña su costo; abrirla muestra la nota en un diálogo.
export function Tarjetas({ n, perms }: VariantProps) {
  const [composing, setComposing] = useState(false);
  const [view, setView] = useState<View | null>(null);
  const [q, setQ] = useState("");
  if (!perms.notes) return <Blocked />;
  const items = itemsOf(n, q);
  return (
    <div className="n-page q-tarjetas">
      <Head />
      <OfflineStrip n={n} />
      {composing ? (
        <div className="q-compose">
          <NotaEditor
            n={n}
            perms={perms}
            base={null}
            onSaved={() => setComposing(false)}
            onCancel={() => setComposing(false)}
          />
        </div>
      ) : (
        <button className="q-fake" onClick={() => setComposing(true)}>
          Escribe una nota o receta…
        </button>
      )}
      <div className="q-tools">
        <Search q={q} setQ={setQ} />
      </div>
      {items.length === 0 && (
        <p className="i-empty">{q ? "Nada coincide." : "Aún no hay notas."}</p>
      )}
      <ul className="q-cards">
        {items.map((i) => (
          <li key={i.key}>
            <Card n={n} perms={perms} item={i} onPick={() => setView(open(i))} />
          </li>
        ))}
      </ul>
      <Modal
        open={Boolean(view)}
        onClose={() => setView(null)}
        className="n-dialog q-dialog"
        label="Nota"
      >
        {view && (
          <>
            <div className="q-sheet-close">
              <CloseIcon onClick={() => setView(null)} />
            </div>
            <Detail n={n} perms={perms} view={view} setView={setView} close={() => setView(null)} />
          </>
        )}
      </Modal>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------
// 3 · Buscador — un solo campo para buscar y crear: si lo que escribes no existe, la primera fila es
// «Crear “…”». La nota se abre en un cajón y la lista no se mueve.
export function Buscador({ n, perms }: VariantProps) {
  const [view, setView] = useState<View | null>(null);
  const [q, setQ] = useState("");
  if (!perms.notes) return <Blocked />;
  const items = itemsOf(n, q);
  const title = q.trim();
  const exists =
    n.recipes.some((r) => r.name.toLowerCase() === title.toLowerCase()) ||
    n.notes.some((x) => x.title.toLowerCase() === title.toLowerCase());
  return (
    <div className="n-page q-pagina">
      <Head />
      <OfflineStrip n={n} />
      <div className="q-tools">
        <Search q={q} setQ={setQ} big />
      </div>
      {items.length === 0 && !title && <p className="i-empty">Aún no hay notas.</p>}
      <Rows
        n={n}
        perms={perms}
        items={items}
        onPick={(i) => setView(open(i))}
        lead={
          title &&
          !exists && (
            <li>
              <button className="q-row q-create" onClick={() => setView(fresh(title))}>
                <span>
                  <b>Crear «{title}»</b>
                  <small>Nota nueva; puedes añadirle ingredientes</small>
                </span>
                <Plus size={16} aria-hidden="true" />
              </button>
            </li>
          )
        }
      />
      <Modal
        open={Boolean(view)}
        onClose={() => setView(null)}
        className="n-drawer q-sheet"
        label="Nota"
      >
        {view && (
          <div className="q-sheet-in">
            <div className="q-sheet-close">
              <CloseIcon onClick={() => setView(null)} />
            </div>
            <Detail n={n} perms={perms} view={view} setView={setView} close={() => setView(null)} />
          </div>
        )}
      </Modal>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Round 4: Tarjetas with panels. Same cards, same nota; what changes is where the nota opens.

const emptyPanel = <p className="i-empty">Elige una nota o escribe una nueva.</p>;
const Fake = ({ onClick }: { onClick: () => void }) => (
  <button className="q-fake" onClick={onClick}>
    Escribe una nota o receta…
  </button>
);

function SidePanel({
  n,
  perms,
  view,
  setView,
}: {
  n: Notas;
  perms: Perms;
  view: View | null;
  setView: (v: View | null) => void;
}) {
  return (
    <aside className="q-side" aria-label="Nota">
      {view ? (
        <>
          <div className="q-sheet-close">
            <CloseIcon onClick={() => setView(null)} />
          </div>
          <Detail n={n} perms={perms} view={view} setView={setView} close={() => setView(null)} />
        </>
      ) : (
        emptyPanel
      )}
    </aside>
  );
}

// A · Lateral — cuadrícula a la izquierda, panel fijo a la derecha. Siempre hay dos zonas.
// B · Adaptable — sin selección, la cuadrícula usa todo el ancho; al abrir una nota, las tarjetas pasan a una
//     columna estrecha y el panel toma el espacio.
function Split({ n, perms, adaptive }: VariantProps & { adaptive?: boolean }) {
  const [view, setView] = useState<View | null>(null);
  const [q, setQ] = useState("");
  if (!perms.notes) return <Blocked />;
  const items = itemsOf(n, q);
  const shown = !adaptive || view;
  return (
    <div
      className="n-page q-lateral"
      data-adaptive={adaptive ? "" : undefined}
      data-open={view ? "" : undefined}
    >
      <Head />
      <OfflineStrip n={n} />
      <div className="q-duo">
        <div className="q-main">
          <Fake onClick={() => setView(fresh())} />
          <div className="q-tools">
            <Search q={q} setQ={setQ} />
          </div>
          {items.length === 0 && (
            <p className="i-empty">{q ? "Nada coincide." : "Aún no hay notas."}</p>
          )}
          <ul className="q-cards">
            {items.map((i) => (
              <li key={i.key}>
                <Card
                  n={n}
                  perms={perms}
                  item={i}
                  active={view?.t === "item" && view.id === i.key}
                  onPick={() => setView(open(i))}
                />
              </li>
            ))}
          </ul>
        </div>
        {shown && <SidePanel n={n} perms={perms} view={view} setView={setView} />}
      </div>
    </div>
  );
}
export const Lateral = (p: VariantProps) => <Split {...p} />;
export const Adaptable = (p: VariantProps) => <Split {...p} adaptive />;

// C · Expandida — sin panel aparte: la tarjeta abierta se convierte en el panel, ocupando la fila completa.
export function Expandida({ n, perms }: VariantProps) {
  const [composing, setComposing] = useState(false);
  const [view, setView] = useState<View | null>(null);
  const [q, setQ] = useState("");
  if (!perms.notes) return <Blocked />;
  const items = itemsOf(n, q);
  const close = () => setView(null);
  return (
    <div className="n-page q-tarjetas">
      <Head />
      <OfflineStrip n={n} />
      {composing ? (
        <div className="q-compose">
          <NotaEditor
            n={n}
            perms={perms}
            base={null}
            onSaved={() => setComposing(false)}
            onCancel={() => setComposing(false)}
          />
        </div>
      ) : (
        <Fake onClick={() => setComposing(true)} />
      )}
      <div className="q-tools">
        <Search q={q} setQ={setQ} />
      </div>
      {items.length === 0 && (
        <p className="i-empty">{q ? "Nada coincide." : "Aún no hay notas."}</p>
      )}
      <ul className="q-cards">
        {items.map((i) =>
          view?.t === "item" && view.id === i.key ? (
            <li key={i.key} className="q-card-open">
              <div className="q-sheet-close">
                <CloseIcon onClick={close} />
              </div>
              <Detail n={n} perms={perms} view={view} setView={setView} close={close} />
            </li>
          ) : (
            <li key={i.key}>
              <Card n={n} perms={perms} item={i} onPick={() => setView(open(i))} />
            </li>
          ),
        )}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Round 5: Lateral 2. Same structure as Lateral; the visual work.
//  · Cards differ by what they hold: a recipe shows how many of its ingredients are priced (one segment each)
//    and its total; an apunte is just text. Masonry columns, so heights follow content.
//  · The panel opens on a new nota (never empty). A recipe reads as a ledger: quantity, ingredient, a dotted
//    leader, cost. The total is the only large number on the page.

const fresh0 = (): View => ({ t: "new", title: "", nonce: 0 });

function Card2({
  n,
  perms,
  item: i,
  active,
  onPick,
}: {
  n: Notas;
  perms: Perms;
  item: Item;
  active: boolean;
  onPick: () => void;
}) {
  const r = i.recipe;
  const c = r && perms.costs ? n.cost(r) : null;
  return (
    <button className="q-c2" data-kind={i.kind} aria-pressed={active} onClick={onPick}>
      <b>{i.title}</b>
      <span className="q-c2-text">{i.note ? i.note.body : r!.description || yieldText(r!)}</span>
      {i.note && <small className="q-c2-when">{i.note.at}</small>}
      {r && (
        <span className="q-c2-foot">
          {c ? (
            <>
              <span
                className="q-cov"
                role="img"
                aria-label={`${r.lines.length - c.missing} de ${r.lines.length} ingredientes con precio`}
              >
                {c.lines.map((l, k) => (
                  <i key={k} data-on={l.costMinor ? "" : undefined} />
                ))}
              </span>
              {c.total !== null ? (
                <span className="n-amount">{fmt(c.total)}</span>
              ) : (
                <span className="q-c2-missing">
                  {c.missing > 0 ? `Falta${c.missing > 1 ? "n" : ""} ${c.missing}` : "Revisar"}
                </span>
              )}
            </>
          ) : (
            <small>{r.lines.length} ingredientes</small>
          )}
        </span>
      )}
    </button>
  );
}

function NotaRead2({
  n,
  perms,
  item,
  onEdit,
}: {
  n: Notas;
  perms: Perms;
  item: Item;
  onEdit: () => void;
}) {
  const { recipe, note } = item;
  if (note)
    return (
      <article className="q-l2">
        <h2 className="q-l2-title">{note.title}</h2>
        <p className="q-l2-meta">{note.at}</p>
        <p className="q-note-body">{note.body}</p>
        <p className="n-help">Los apuntes no se editan ni se borran.</p>
      </article>
    );
  if (!recipe) return null;
  const c = perms.costs ? n.cost(recipe) : null;
  return (
    <article className="q-l2">
      <div className="q-read-head">
        <h2 className="q-l2-title">{recipe.name}</h2>
        <button className="i-quiet" onClick={onEdit}>
          Editar nueva versión
        </button>
      </div>
      <p className="q-l2-meta">
        <span>{yieldText(recipe)}</span>
        <span>Versión {recipe.version}</span>
      </p>
      {recipe.description && <p className="q-desc">{recipe.description}</p>}
      <ul className="q-ledger">
        {recipe.lines.map((l, i) => (
          <li key={l.id}>
            <span className="q-ledger-qty">
              {l.quantity} {unitName(l.unit)}
            </span>
            <span className="q-ledger-name">
              {l.name}
              {l.item && <small>En Inventario</small>}
            </span>
            <span className="q-ledger-dots" aria-hidden="true" />
            {c ? (
              <CostCell
                n={n}
                line={l}
                source={c.lines[i].source}
                amount={c.lines[i].costMinor ? displayIngredientCost(c.lines[i].costMinor) : null}
              />
            ) : null}
          </li>
        ))}
      </ul>
      {c ? (
        <>
          <Extras n={n} recipe={recipe} />
          <p className="q-l2-total" data-done={c.total !== null || undefined}>
            <span>{c.total !== null ? "Elaboración estimada" : "Estimación incompleta"}</span>
            {c.total !== null ? (
              <b>{fmt(c.total)}</b>
            ) : (
              <b>{c.missing > 0 ? `Faltan ${c.missing}` : "Revisar"}</b>
            )}
          </p>
          <p className="n-help">
            {c.total === null && c.missing > 0
              ? "Toca «Poner precio» o vincula el ingrediente a Inventario. "
              : ""}
            Es una estimación, no el costo real ni la ganancia. Los precios manuales y adicionales
            no se guardan.
          </p>
        </>
      ) : (
        <p className="n-help">{need.costs}</p>
      )}
    </article>
  );
}

export function Lateral2({ n, perms }: VariantProps) {
  const [view, setView] = useState<View>(fresh0);
  const [q, setQ] = useState("");
  if (!perms.notes) return <Blocked />;
  const items = itemsOf(n, q);
  const reset = () => setView({ ...fresh0(), nonce: Date.now() });
  return (
    <div className="n-page q-lateral q-l2-page">
      <Head>
        <button className="n-button" onClick={reset}>
          Nueva nota
        </button>
      </Head>
      <OfflineStrip n={n} />
      <div className="q-duo">
        <div className="q-main">
          <div className="q-tools">
            <Search q={q} setQ={setQ} />
          </div>
          {items.length === 0 && (
            <p className="i-empty">{q ? "Nada coincide." : "Aún no hay notas."}</p>
          )}
          <ul className="q-masonry">
            {items.map((i) => (
              <li key={i.key}>
                <Card2
                  n={n}
                  perms={perms}
                  item={i}
                  active={view.t === "item" && view.id === i.key}
                  onPick={() => setView(open(i))}
                />
              </li>
            ))}
          </ul>
        </div>
        <aside className="q-side q-l2-side" aria-label="Nota">
          {view.t === "item" && (
            <div className="q-sheet-close">
              <CloseIcon onClick={reset} label="Cerrar y volver a nota nueva" />
            </div>
          )}
          {view.t === "new" && <h2 className="q-l2-title q-l2-new">Nota nueva</h2>}
          <Detail
            n={n}
            perms={perms}
            view={view}
            setView={setView}
            close={reset}
            Read={NotaRead2}
            plain
          />
        </aside>
      </div>
    </div>
  );
}
