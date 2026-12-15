import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Plus, X } from "lucide-react";
import { displayIngredientCost } from "@/notes/recipe-costs";
import {
  NAME,
  fmt,
  sources,
  uid,
  unitsList,
  type Draft,
  type Line,
  type Note,
  type Notas,
  type Recipe,
  type Role,
} from "./data";

// Permissions as production names them (business-types.ts): «Operar Notas» (notes.write), «Consultar costos»
// (costs.read). Reading Notas also needs notes.write: there is no read-only role.
export type Perms = { notes: boolean; costs: boolean };
export const permsOf = (role: Role): Perms => ({
  notes: role !== "none",
  costs: role === "all" || role === "empty",
});
export const need = {
  notes: "Esta persona no tiene permiso para operar Notas. Necesitas el permiso «Operar Notas».",
  costs: "Hace falta el permiso «Consultar costos» para ver precios de compra y estimaciones.",
  offline: "Guardar necesita conexión. Notas no guarda borradores en este celular.",
};
export type VariantProps = { n: Notas; perms: Perms };

export function Toast({ n }: { n: Notas }) {
  const { notice, clearNotice } = n;
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(clearNotice, 3600);
    return () => clearTimeout(timer);
  }, [notice, clearNotice]);
  return (
    <p className="h-toast" role="status">
      {notice}
    </p>
  );
}

export function Head({ children }: { children?: ReactNode }) {
  return (
    <header className="n-head i-head">
      <div>
        <p className="n-eyebrow">Gestión</p>
        <h1>{NAME}</h1>
        <p className="n-lede">
          Notas del negocio; con ingredientes son recetas. Una receta es una referencia escrita;
          guardarla no registra producción.
        </p>
      </div>
      {children && <div className="i-head-actions">{children}</div>}
    </header>
  );
}

export function Blocked() {
  return (
    <div className="n-page">
      <Head />
      <p className="i-empty">{need.notes}</p>
    </div>
  );
}

export function OfflineStrip({ n }: { n: Notas }) {
  if (n.online) return null;
  return (
    <p className="i-strip">
      <span className="n-state" data-tone="warn">
        Sin conexión. Puedes leer lo ya cargado; guardar necesita conexión.
      </span>
    </p>
  );
}

export function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <label className="i-field">
      <span className="i-label">
        {label}
        {error && <span data-error>{error}</span>}
      </span>
      {children}
    </label>
  );
}

export function CloseIcon({ onClick, label = "Cerrar" }: { onClick: () => void; label?: string }) {
  return (
    <button className="n-icon" type="button" aria-label={label} onClick={onClick}>
      <X size={18} aria-hidden="true" />
    </button>
  );
}

// ---- Apuntes ----

export function NoteForm({ n, onDone }: { n: Notas; onDone?: () => void }) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [tried, setTried] = useState(false);
  const bad = !title.trim() || !body.trim();
  function submit(event: FormEvent) {
    event.preventDefault();
    setTried(true);
    if (bad || !n.online) return;
    n.addNote(title.trim(), body.trim());
    setTitle("");
    setBody("");
    setTried(false);
    onDone?.();
  }
  return (
    <form className="i-form q-form" onSubmit={submit} noValidate>
      <Field label="Título" error={tried && !title.trim() ? "Escribe un título." : undefined}>
        <input
          className="i-in"
          maxLength={120}
          autoComplete="off"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </Field>
      <Field label="Contenido" error={tried && !body.trim() ? "Escribe el contenido." : undefined}>
        <textarea
          className="i-in q-area"
          maxLength={10000}
          rows={4}
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
      </Field>
      {!n.online && <p className="n-help">{need.offline}</p>}
      <button className="n-primary" type="submit" disabled={!n.online}>
        Guardar apunte
      </button>
    </form>
  );
}

export function NoteBody({ note }: { note: Note }) {
  return (
    <>
      <p className="q-note-body">{note.body}</p>
      <p className="n-help">{note.at} · Los apuntes no se editan ni se borran.</p>
    </>
  );
}

// ---- Recetas: leer ----

export const yieldText = (r: Recipe) =>
  r.yieldQty ? `Rinde ${r.yieldQty} ${r.yieldUnit}` : "Rendimiento no indicado";
export const unitName = (u: string) => (u === "unit" ? "ud." : u);

export function RecipeRead({ recipe }: { recipe: Recipe }) {
  return (
    <div className="q-read">
      <p className="q-sub">
        {yieldText(recipe)} · v{recipe.version}
      </p>
      {recipe.description && <p className="q-desc">{recipe.description}</p>}
      <ul className="q-ing">
        {recipe.lines.map((l) => (
          <li key={l.id}>
            <span className="n-amount">
              {l.quantity} {unitName(l.unit)}
            </span>
            <span>{l.name}</span>
            {l.item && <small>Vinculado a Inventario</small>}
          </li>
        ))}
      </ul>
      <p className="n-help">Las versiones anteriores se conservan.</p>
    </div>
  );
}

// ---- Recetas: editar (una versión nueva) ----

const blank = (): Line => ({ id: uid("l"), name: "", quantity: "", unit: "g", item: null });
const num = (v: string) => Number(v.replace(",", "."));

export function RecipeEditor({
  n,
  recipe,
  onDone,
  onCancel,
}: {
  n: Notas;
  recipe: Recipe | null;
  onDone: (id: string) => void;
  onCancel?: () => void;
}) {
  const [name, setName] = useState(recipe?.name ?? "");
  const [description, setDescription] = useState(recipe?.description ?? "");
  const [yieldQty, setYieldQty] = useState(recipe?.yieldQty ?? "");
  const [yieldUnit, setYieldUnit] = useState(recipe?.yieldUnit ?? "");
  const [lines, setLines] = useState<Line[]>(() =>
    recipe ? recipe.lines.map((l) => ({ ...l })) : [blank()],
  );
  const [tried, setTried] = useState(false);
  const patch = (id: string, p: Partial<Line>) =>
    setLines((list) => list.map((l) => (l.id === id ? { ...l, ...p } : l)));
  const lineBad = (l: Line) => !l.name.trim() || !(num(l.quantity) > 0) || !l.unit.trim();
  const yieldBad = (yieldQty || yieldUnit) && (!(num(yieldQty) > 0) || !yieldUnit.trim());
  const bad = !name.trim() || !lines.length || lines.some(lineBad) || Boolean(yieldBad);
  const next = (recipe?.version ?? 0) + 1;
  function submit(event: FormEvent) {
    event.preventDefault();
    setTried(true);
    if (bad || !n.online) return;
    const draft: Draft = {
      id: recipe?.id ?? null,
      name: name.trim(),
      description: description.trim(),
      yieldQty: yieldQty.trim(),
      yieldUnit: yieldQty.trim() ? yieldUnit.trim() : "",
      lines: lines.map((l) => ({ ...l, name: l.name.trim(), quantity: l.quantity.trim() })),
    };
    onDone(n.saveRecipe(draft));
  }
  return (
    <form className="i-form q-form" onSubmit={submit} noValidate>
      <Field
        label="Nombre de la receta"
        error={tried && !name.trim() ? "Escribe un nombre." : undefined}
      >
        <input
          className="i-in"
          maxLength={120}
          autoComplete="off"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </Field>
      <Field label="Descripción (opcional)">
        <textarea
          className="i-in q-area"
          maxLength={2000}
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </Field>
      <div className="i-grid2">
        <Field
          label="Rinde (opcional)"
          error={tried && yieldBad && !(num(yieldQty) > 0) ? "Cantidad mayor que cero." : undefined}
        >
          <input
            className="i-in"
            inputMode="decimal"
            autoComplete="off"
            placeholder="Puede completarse después"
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
      <fieldset className="q-fieldset">
        <legend className="i-label">Ingredientes</legend>
        <datalist id="q-units">
          {unitsList.map((u) => (
            <option key={u} value={u} />
          ))}
        </datalist>
        {lines.map((l, index) => (
          <div className="q-erow" key={l.id} data-bad={tried && lineBad(l) ? "" : undefined}>
            <input
              className="i-in"
              aria-label={`Cantidad del ingrediente ${index + 1}`}
              placeholder="Cantidad"
              inputMode="decimal"
              autoComplete="off"
              value={l.quantity}
              onChange={(e) => patch(l.id, { quantity: e.target.value })}
            />
            <input
              className="i-in"
              aria-label={`Unidad del ingrediente ${index + 1}`}
              placeholder="Unidad"
              list="q-units"
              maxLength={20}
              autoComplete="off"
              value={l.unit}
              onChange={(e) => patch(l.id, { unit: e.target.value })}
            />
            <input
              className="i-in q-ename"
              aria-label={`Nombre del ingrediente ${index + 1}`}
              placeholder="Ingrediente"
              maxLength={120}
              autoComplete="off"
              value={l.name}
              onChange={(e) => patch(l.id, { name: e.target.value, item: null })}
            />
            <button
              type="button"
              className="n-icon q-erm"
              aria-label={`Quitar ingrediente ${index + 1}`}
              disabled={lines.length === 1}
              onClick={() => setLines((list) => list.filter((x) => x.id !== l.id))}
            >
              <X size={16} aria-hidden="true" />
            </button>
            <select
              className="i-in q-elink"
              aria-label={`Inventario del ingrediente ${index + 1}`}
              value={l.item ?? ""}
              onChange={(e) => {
                const s = sources.find((x) => x.id === e.target.value);
                patch(l.id, s ? { item: s.id, name: s.name, unit: s.unit } : { item: null });
              }}
            >
              <option value="">Sin vincular a Inventario</option>
              {sources.map((s) => (
                <option key={s.id} value={s.id}>
                  Inventario: {s.name}
                </option>
              ))}
            </select>
          </div>
        ))}
        {tried && lines.some(lineBad) && (
          <p className="n-help" data-error>
            Cada ingrediente necesita nombre, cantidad mayor que cero y unidad.
          </p>
        )}
        <button
          type="button"
          className="i-quiet q-add"
          onClick={() => setLines((l) => [...l, blank()])}
        >
          <Plus size={14} aria-hidden="true" /> Añadir ingrediente
        </button>
      </fieldset>
      <p className="n-help">
        {recipe
          ? `Guardar crea la versión v${next} y conserva las anteriores. No registra producción.`
          : "Guardar crea la versión v1. No registra producción."}
      </p>
      {!n.online && <p className="n-help">{need.offline}</p>}
      <div className="q-actions">
        <button className="n-primary" type="submit" disabled={!n.online}>
          {recipe ? `Guardar como v${next}` : "Guardar receta"}
        </button>
        {onCancel && (
          <button type="button" className="n-button" onClick={onCancel}>
            Cancelar
          </button>
        )}
      </div>
    </form>
  );
}

// ---- Costos ----

export function costLabel(n: Notas, r: Recipe) {
  const c = n.cost(r);
  return c.total !== null
    ? { done: true, text: fmt(c.total), note: "Estimación completa" }
    : {
        done: false,
        text: "Incompleta",
        note: c.missing
          ? `Falta precio en ${c.missing} de ${r.lines.length}`
          : "Revisa los adicionales",
      };
}

export function CostBlock({ n, recipe, perms }: { n: Notas; recipe: Recipe; perms: Perms }) {
  if (!perms.costs) return <p className="i-empty">{need.costs}</p>;
  const c = n.cost(recipe);
  const extras = n.extras[recipe.id] ?? [];
  const setExtra = (id: string, p: Partial<(typeof extras)[number]>) =>
    n.setExtras(
      recipe.id,
      extras.map((e) => (e.id === id ? { ...e, ...p } : e)),
    );
  return (
    <div className="q-cost">
      <p className="n-help">
        Son estimaciones de ingredientes y adicionales; no son el costo real de lo vendido ni la
        ganancia. Los precios manuales y adicionales no se guardan.
      </p>
      <ul className="q-clines">
        {recipe.lines.map((l, i) => {
          const est = c.lines[i];
          return (
            <li key={l.id}>
              <div className="q-cname">
                <b>{l.name}</b>
                <small>
                  {l.quantity} {unitName(l.unit)}
                </small>
              </div>
              <div className="q-cval">
                {est.costMinor ? (
                  <>
                    <span className="n-amount">{fmt(displayIngredientCost(est.costMinor))}</span>
                    <small>{est.source}</small>
                  </>
                ) : (
                  <span className="n-state" data-tone="warn">
                    {est.reason}
                  </span>
                )}
              </div>
              <label className="q-manual">
                <span className="i-label">Precio por {unitName(l.unit)}</span>
                <input
                  className="i-in"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="Opcional"
                  value={n.manual[l.id] ?? ""}
                  onChange={(e) => n.setManual(l.id, e.target.value)}
                />
              </label>
            </li>
          );
        })}
      </ul>
      <h3 className="q-h3">Adicionales estimados</h3>
      {extras.map((e) => (
        <div className="q-xrow" key={e.id}>
          <input
            className="i-in"
            aria-label="Concepto del adicional"
            placeholder="Concepto"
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
        <Plus size={14} aria-hidden="true" /> Añadir costo adicional
      </button>
      <p className="q-total" data-done={c.total !== null || undefined}>
        {c.total === null ? (
          <>
            <span className="n-state" data-tone="warn">
              Estimación incompleta
            </span>
            <small>
              {c.missing > 0
                ? `Falta precio en ${c.missing} ${c.missing === 1 ? "ingrediente" : "ingredientes"}. Vincúlalo a una compra o escribe un precio manual.`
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
      {!recipe.yieldQty && (
        <p className="n-help">
          Falta el rendimiento: el costo total se puede consultar, pero no dividir por unidad.
        </p>
      )}
    </div>
  );
}
