import { uid, type Draft, type Line, type Note, type Recipe } from "../data";

// Notas as plain text: «---» header = metadata (this is a recipe), the rest is markdown-ish body.
// UI-only mapping: storage stays as production has it (apunte = title + body, recipe = structured lines).
//   ---                              # Título del apunte
//   tipo: receta
//   nombre: Cold brew                Texto del apunte.
//   rinde: 5 l
//   ---
//   Descripción.
//   ## Ingredientes
//   - 1000 g Café de la casa

const unitOut = (u: string) => (u === "unit" ? "ud" : u);
const unitIn = (u: string) => (/^(ud|uds|unit|unidad|unidades)\.?$/i.test(u) ? "unit" : u);
export const norm = (s: string) => s.trim().toLowerCase();

export const noteText = (n: Note) => `# ${n.title}\n\n${n.body}\n`;
export const recipeText = (r: Recipe) =>
  [
    "---",
    "tipo: receta",
    `nombre: ${r.name}`,
    `versión: ${r.version}`,
    `rinde: ${r.yieldQty ? `${r.yieldQty} ${r.yieldUnit}` : ""}`,
    "---",
    r.description,
    "",
    "## Ingredientes",
    ...r.lines.map((l) => `- ${l.quantity} ${unitOut(l.unit)} ${l.name}`),
    "",
  ].join("\n");
export const templates = {
  note: "# Título\n\nEscribe aquí.\n",
  recipe:
    "---\ntipo: receta\nnombre: \nrinde: \n---\nDescripción opcional.\n\n## Ingredientes\n- 100 g Ingrediente\n",
};

export type Parsed =
  | { kind: "recipe"; draft: Draft; errors: string[] }
  | { kind: "note"; title: string; body: string; errors: string[] };

// `existing` keeps line ids (so manual prices survive) and `links` keeps the Inventario link per line name:
// renaming a line drops its link, exactly as typing a name does in production.
export function parseDoc(
  text: string,
  existing: Recipe | null,
  links: Record<string, string | null>,
): Parsed {
  const errors: string[] = [];
  const meta: Record<string, string> = {};
  let rest = text;
  const head = /^---[ \t]*\n([\s\S]*?)\n---[ \t]*(?:\n|$)/.exec(text);
  if (head) {
    rest = text.slice(head[0].length);
    for (const row of head[1].split("\n")) {
      const at = row.indexOf(":");
      if (at > 0) meta[norm(row.slice(0, at))] = row.slice(at + 1).trim();
      else if (row.trim()) errors.push(`Encabezado: «${row.trim()}» no es «clave: valor».`);
    }
  } else if (text.startsWith("---")) errors.push("El encabezado no se cierra con «---».");

  if (!head || norm(meta.tipo ?? "") !== "receta") {
    if (head) errors.push("«tipo» debe ser «receta». Sin encabezado, es un apunte.");
    const m = /^\s*#\s+(.+)\n?([\s\S]*)$/.exec(rest);
    const title = m?.[1].trim() ?? "";
    const body = (m?.[2] ?? "").trim();
    if (!title) errors.push("Un apunte empieza con «# Título».");
    if (title.length > 120) errors.push("El título pasa de 120 caracteres.");
    if (!body) errors.push("Falta el contenido del apunte.");
    if (body.length > 10000) errors.push("El contenido pasa de 10 000 caracteres.");
    return { kind: "note", title, body, errors };
  }

  const split = /^##\s+ingredientes\s*$/im.exec(rest);
  const description = (split ? rest.slice(0, split.index) : rest).trim();
  const lines: Line[] = [];
  if (!split) errors.push("Falta la sección «## Ingredientes».");
  else
    rest
      .slice(split.index + split[0].length)
      .split("\n")
      .filter((r) => r.trim())
      .forEach((row) => {
        const m = /^[-*]\s+([\d.,]+)\s*([^\s\d.,]+)\s+(.+)$/.exec(row.trim());
        const quantity = m?.[1] ?? "";
        if (!m || !(Number(quantity.replace(",", ".")) > 0)) {
          errors.push(`Ingrediente no válido: «${row.trim()}». Usa «- 100 g Nombre».`);
          return;
        }
        const name = m[3].trim();
        const prior = existing?.lines.find((l) => norm(l.name) === norm(name));
        lines.push({
          id: prior?.id ?? `new-${lines.length}`,
          name,
          quantity,
          unit: unitIn(m[2]),
          item: links[norm(name)] ?? null,
        });
      });
  if (split && !lines.length && !errors.length) errors.push("Añade al menos un ingrediente.");

  const name = meta.nombre ?? "";
  if (!name) errors.push("Falta «nombre» en el encabezado.");
  let yieldQty = "";
  let yieldUnit = "";
  if (meta["rinde"]) {
    const m = /^([\d.,]+)\s+(\S.*)$/.exec(meta["rinde"]);
    if (!m || !(Number(m[1].replace(",", ".")) > 0))
      errors.push("«rinde» va como «5 l» o «24 unidades».");
    else [, yieldQty, yieldUnit] = m;
  }
  return {
    kind: "recipe",
    errors,
    draft: { id: existing?.id ?? null, name, description, yieldQty, yieldUnit, lines },
  };
}

export const withIds = (d: Draft): Draft => ({
  ...d,
  lines: d.lines.map((l) => (l.id.startsWith("new-") ? { ...l, id: uid("l") } : l)),
});
