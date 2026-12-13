import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { createBackendClient, getSessionOrCreateAnonymous } from "@/backend/client";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { BusinessFrame } from "@/business/BusinessFrame";
import { RecipeCosts } from "./RecipeCosts";
import "../business/business.css";
import { attempt } from "@/lib/utils";

const url = import.meta.env.VITE_SUPABASE_URL,
  key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const client = url && key ? createBackendClient(url, key) : null;
type Business = {
  id: string;
  name: string;
  enabled_modules: string[];
  currency: string;
  locale: string;
};
type Ingredient = {
  id: string;
  name: string;
  quantity: string;
  unit: string;
  inventoryItemId: string | null;
};
const newIngredient = (): Ingredient => ({
  id: crypto.randomUUID(),
  name: "",
  quantity: "",
  unit: "g",
  inventoryItemId: null,
});
type IngredientSource = { id: string; name: string; base_unit: string };
type Recipe = {
  id: string;
  version: number;
  name: string;
  description: string;
  yield_quantity: number | null;
  yield_unit: string | null;
  ingredients: Array<{
    name: string;
    quantity: string;
    unit: string;
    inventory_item_id: string | null;
  }>;
};
type Note = { id: string; title: string; body: string; created_at: string };
function errorText(error: unknown) {
  return error instanceof Error ? error.message : "No se pudo completar la operación.";
}

type Submit = (action: () => Promise<string>) => Promise<void>;

function NoteForm({
  businessId,
  working,
  submit,
}: {
  businessId: string;
  working: boolean;
  submit: Submit;
}) {
  const [title, setTitle] = useState(""),
    [body, setBody] = useState("");
  function save(event: FormEvent) {
    event.preventDefault();
    void submit(async () => {
      const result = await client!.rpc("create_business_note", {
        p_operation_id: crypto.randomUUID(),
        p_business_id: businessId,
        p_title: title.trim(),
        p_body: body.trim(),
      });
      if (result.error) throw result.error;
      setTitle("");
      setBody("");
      return "Apunte guardado.";
    });
  }
  return (
    <section className="business-card">
      <h2>Apunte general</h2>
      <form onSubmit={save}>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="note-title">Título</FieldLabel>
            <Input
              id="note-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={120}
              required
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="note-body">Contenido</FieldLabel>
            <textarea
              id="note-body"
              value={body}
              onChange={(event) => setBody(event.target.value)}
              maxLength={10000}
              required
            />
          </Field>
          <Button type="submit" disabled={working}>
            Guardar apunte
          </Button>
        </FieldGroup>
      </form>
    </section>
  );
}

function IngredientRow({
  line,
  index,
  sources,
  removable,
  update,
  remove,
}: {
  line: Ingredient;
  index: number;
  sources: IngredientSource[];
  removable: boolean;
  update: (patch: Partial<Ingredient>) => void;
  remove: () => void;
}) {
  return (
    <article className="member-card">
      <strong>Ingrediente {index + 1}</strong>
      {sources.length > 0 && (
        <Field>
          <FieldLabel htmlFor={`recipe-source-${index}`}>
            Ingrediente conocido (selección explícita)
          </FieldLabel>
          <select
            id={`recipe-source-${index}`}
            value={line.inventoryItemId ?? ""}
            onChange={(event) => {
              const source = sources.find((item) => item.id === event.target.value);
              update({
                inventoryItemId: source?.id ?? null,
                name: source?.name ?? line.name,
                unit: source?.base_unit ?? line.unit,
              });
            }}
          >
            <option value="">Escribir nombre sin vincular</option>
            {sources.map((source) => (
              <option key={source.id} value={source.id}>
                {source.name}
              </option>
            ))}
          </select>
        </Field>
      )}
      <Field>
        <FieldLabel htmlFor={`recipe-ingredient-${index}`}>
          Nombre, sin coincidencias automáticas
        </FieldLabel>
        <Input
          id={`recipe-ingredient-${index}`}
          value={line.name}
          onChange={(event) => update({ name: event.target.value, inventoryItemId: null })}
          maxLength={120}
          required
        />
      </Field>
      <Field>
        <FieldLabel htmlFor={`recipe-quantity-${index}`}>Cantidad</FieldLabel>
        <Input
          id={`recipe-quantity-${index}`}
          type="number"
          min="0.000001"
          step="any"
          value={line.quantity}
          onChange={(event) => update({ quantity: event.target.value })}
          required
        />
      </Field>
      <Field>
        <FieldLabel htmlFor={`recipe-unit-${index}`}>Unidad</FieldLabel>
        <Input
          id={`recipe-unit-${index}`}
          value={line.unit}
          onChange={(event) => update({ unit: event.target.value })}
          maxLength={20}
          required
        />
      </Field>
      <Button type="button" variant="outline" disabled={!removable} onClick={remove}>
        Quitar ingrediente
      </Button>
    </article>
  );
}

function RecipeForm({
  businessId,
  recipe,
  sources,
  working,
  submit,
  onReset,
}: {
  businessId: string;
  recipe: Recipe | null;
  sources: IngredientSource[];
  working: boolean;
  submit: Submit;
  onReset: () => void;
}) {
  const [recipeId, setRecipeId] = useState(recipe?.id ?? null),
    [name, setName] = useState(recipe?.name ?? ""),
    [description, setDescription] = useState(recipe?.description ?? ""),
    [yieldQuantity, setYieldQuantity] = useState(
      recipe?.yield_quantity == null ? "" : String(recipe.yield_quantity),
    ),
    [yieldUnit, setYieldUnit] = useState(recipe?.yield_unit ?? ""),
    [ingredients, setIngredients] = useState<Ingredient[]>(() =>
      recipe
        ? recipe.ingredients.map((line) => ({
            id: crypto.randomUUID(),
            name: line.name,
            quantity: String(line.quantity),
            unit: line.unit,
            inventoryItemId: line.inventory_item_id,
          }))
        : [newIngredient()],
    );
  function save(event: FormEvent) {
    event.preventDefault();
    void submit(async () => {
      const result = await client!.rpc("save_business_recipe", {
        p_operation_id: crypto.randomUUID(),
        p_business_id: businessId,
        p_recipe_id: recipeId,
        p_name: name.trim(),
        p_description: description,
        p_yield_quantity: yieldQuantity ? Number(yieldQuantity) : null,
        p_yield_unit: yieldQuantity ? yieldUnit : null,
        p_ingredients: ingredients.map((line) => ({
          name: line.name.trim(),
          quantity: line.quantity,
          unit: line.unit,
          inventory_item_id: line.inventoryItemId,
        })),
      });
      if (result.error) throw result.error;
      setRecipeId(result.data.id);
      return "Receta guardada como referencia. No registra producción ni existencias.";
    });
  }
  return (
    <section className="business-card">
      <h2>{recipeId ? "Editar receta" : "Receta nueva"}</h2>
      <p>
        Las cantidades, unidades y resultado son referencias para consultar y estimar. Guardar no
        crea producción, gasto, reserva ni consumo.
      </p>
      <form onSubmit={save}>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="recipe-name">Nombre de la receta</FieldLabel>
            <Input
              id="recipe-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={120}
              required
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="recipe-description">Descripción (opcional)</FieldLabel>
            <textarea
              id="recipe-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={2000}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="recipe-yield">Cantidad resultante (opcional)</FieldLabel>
            <Input
              id="recipe-yield"
              type="number"
              min="0.000001"
              step="any"
              value={yieldQuantity}
              onChange={(event) => setYieldQuantity(event.target.value)}
              placeholder="Puede completarse después"
            />
          </Field>
          {yieldQuantity && (
            <Field>
              <FieldLabel htmlFor="recipe-yield-unit">Unidad del resultado</FieldLabel>
              <Input
                id="recipe-yield-unit"
                value={yieldUnit}
                onChange={(event) => setYieldUnit(event.target.value)}
                maxLength={20}
                required
              />
            </Field>
          )}
          {ingredients.map((line, index) => (
            <IngredientRow
              key={line.id}
              line={line}
              index={index}
              sources={sources}
              removable={ingredients.length > 1}
              update={(patch) =>
                setIngredients((current) =>
                  current.map((item) => (item.id === line.id ? { ...item, ...patch } : item)),
                )
              }
              remove={() =>
                setIngredients((current) => current.filter((item) => item.id !== line.id))
              }
            />
          ))}
          <Button
            type="button"
            variant="outline"
            onClick={() => setIngredients((current) => [...current, newIngredient()])}
          >
            Añadir ingrediente
          </Button>
          <Button type="submit" disabled={working}>
            Guardar receta
          </Button>
          {recipeId && (
            <Button type="button" variant="outline" onClick={onReset}>
              Nueva receta
            </Button>
          )}
        </FieldGroup>
      </form>
    </section>
  );
}

function RecipeList({ recipes, onEdit }: { recipes: Recipe[]; onEdit: (recipe: Recipe) => void }) {
  return (
    <section className="business-card">
      <h2>Recetas</h2>
      {recipes.map((recipe) => (
        <article className="member-card" key={recipe.id}>
          <strong>
            {recipe.name} · v{recipe.version}
          </strong>
          <p>
            {recipe.description || "Sin descripción"}
            {recipe.yield_quantity !== null
              ? ` · Resultado ${recipe.yield_quantity} ${recipe.yield_unit}`
              : " · Rendimiento no indicado"}
          </p>
          <ul>
            {/* ponytail: read-only server list, never reordered; index key is stable */}
            {recipe.ingredients.map((line, index) => (
              <li key={index}>
                {line.quantity} {line.unit} · {line.name}
                {line.inventory_item_id ? " · ingrediente seleccionado" : ""}
              </li>
            ))}
          </ul>
          <Button type="button" variant="outline" onClick={() => onEdit(recipe)}>
            Editar nueva versión
          </Button>
        </article>
      ))}
      {!recipes.length && <p>Aún no hay recetas.</p>}
    </section>
  );
}

export function Notes() {
  const [session, setSession] = useState<Session | null>(null),
    [business, setBusiness] = useState<Business | null>(null);
  const [canWrite, setCanWrite] = useState(false),
    [canReadCosts, setCanReadCosts] = useState(false),
    [permissions, setPermissions] = useState<Record<string, boolean>>({}),
    [sources, setSources] = useState<IngredientSource[]>([]),
    [notes, setNotes] = useState<Note[]>([]),
    [recipes, setRecipes] = useState<Recipe[]>([]);
  // New key remounts RecipeForm so its fields reset to the chosen recipe.
  const [draft, setDraft] = useState<{ key: string; recipe: Recipe | null }>(() => ({
    key: crypto.randomUUID(),
    recipe: null,
  }));
  const [working, setWorking] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  async function load() {
    if (!client) return;
    const session = await getSessionOrCreateAnonymous(client);
    setSession(session);
    if (!session) return;
    const membership = await client
      .from("business_members")
      .select("business_id,permissions")
      .eq("user_id", session.user.id)
      .limit(1)
      .single();
    if (membership.error) throw membership.error;
    const granted = membership.data.permissions as Record<string, boolean>;
    const permission = granted["notes.write"];
    setPermissions(granted);
    setCanWrite(Boolean(permission));
    setCanReadCosts(Boolean(granted["costs.read"]));
    const profile = await client
      .from("test_businesses")
      .select("id,name,enabled_modules,currency,locale,accent")
      .eq("id", membership.data.business_id)
      .single();
    if (profile.error) throw profile.error;
    setBusiness(profile.data);
    if (permission && profile.data.enabled_modules.includes("notas")) {
      const [noteRows, recipeRows] = await Promise.all([
        client.rpc("list_business_notes", { p_business_id: profile.data.id }),
        client.rpc("list_business_recipes", { p_business_id: profile.data.id }),
      ]);
      if (noteRows.error) throw noteRows.error;
      if (recipeRows.error) throw recipeRows.error;
      setNotes(noteRows.data as Note[]);
      setRecipes(recipeRows.data as unknown as Recipe[]);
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
      } else setSources([]);
    }
  }
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- fetch on mount; setters run after awaits
    void load().catch((cause) => setError(errorText(cause)));
  }, []);
  const submit: Submit = async (action) => {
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
  function editRecipe(recipe: Recipe | null) {
    setDraft({ key: crypto.randomUUID(), recipe });
    if (recipe) setNotice("Editas una nueva versión de esta receta; las anteriores se conservan.");
  }
  if (!client)
    return (
      <main className="mx-auto w-full max-w-[1040px] px-[clamp(12px,3vw,32px)] pt-6 pb-12 [&_h1]:text-[clamp(24px,4vw,36px)] [&_h1]:font-extrabold [&>header]:pb-4">
        <h1>Notas</h1>
        <p>Configura el backend local para continuar.</p>
      </main>
    );
  return (
    <BusinessFrame business={business} permissions={permissions} active="notas">
      <main
        id="business-content"
        className="mx-auto w-full max-w-[1040px] px-[clamp(12px,3vw,32px)] pt-6 pb-12 [&_h1]:text-[clamp(24px,4vw,36px)] [&_h1]:font-extrabold [&>header]:pb-4"
      >
        <header className="business-header">
          <div>
            <p className="eyebrow">APUNTES Y RECETAS</p>
            <h1>{business?.name ?? "Notas"}</h1>
            <p>
              Una receta es una referencia escrita; no registra producción ni consume existencias.
            </p>
          </div>
        </header>
        {!session ? (
          <p>
            Inicia sesión en <a href="/configuracion">Configuración</a>.
          </p>
        ) : !business?.enabled_modules.includes("notas") ? (
          <p>Notas está desactivado. Su historial se conserva.</p>
        ) : !canWrite ? (
          <p>Esta persona no tiene permiso para editar Notas.</p>
        ) : (
          <>
            <NoteForm businessId={business.id} working={working} submit={submit} />
            <RecipeForm
              key={draft.key}
              businessId={business.id}
              recipe={draft.recipe}
              sources={sources}
              working={working}
              submit={submit}
              onReset={() => editRecipe(null)}
            />
            {error && <p role="alert">{error}</p>}
            {notice && <p role="status">{notice}</p>}
            <section className="business-card">
              <h2>Apuntes</h2>
              {notes.map((note) => (
                <article className="member-card" key={note.id}>
                  <strong>{note.title}</strong>
                  <p>{note.body}</p>
                  <small>{new Date(note.created_at).toLocaleString()}</small>
                </article>
              ))}
              {!notes.length && <p>Aún no hay apuntes.</p>}
            </section>
            <RecipeList recipes={recipes} onEdit={editRecipe} />
            <RecipeCosts
              businessId={business.id}
              currency={business.currency}
              locale={business.locale}
              recipes={recipes}
              canReadCosts={canReadCosts}
            />
          </>
        )}
      </main>
    </BusinessFrame>
  );
}
