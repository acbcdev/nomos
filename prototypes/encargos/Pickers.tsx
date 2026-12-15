import { useState } from "react";
import { money } from "../marco/demo";
import { catalog, Stepper, type DraftApi } from "./parts";

type Product = (typeof catalog)[number];
const norm = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const find = (q: string) => {
  const words = norm(q).split(/\s+/).filter(Boolean);
  return words.length ? catalog.filter(([n]) => words.every((w) => norm(n).includes(w))) : [];
};
const pick = (names: string[]) => names.map((n) => catalog.find(([name]) => name === n)!);
const frequent = pick([
  "Pandebono",
  "Torta de zanahoria",
  "Croissant",
  "Brownie",
  "Termo de café",
  "Torta de cumpleaños (20 porciones)",
]);
const groups = ["Frecuentes", ...new Set(catalog.map(([, , c]) => c))];

function Tiles({ items, draft: { d, setQty } }: { items: Product[]; draft: DraftApi }) {
  return (
    <div className="e-tiles">
      {items.map(([name, price]) => (
        <button
          key={name}
          className="e-tile"
          data-on={d.qty[name] > 0 || undefined}
          aria-label={`Agregar ${name}, ${money(price)}`}
          onClick={() => setQty(name, (d.qty[name] ?? 0) + 1)}
        >
          <span>{name}</span>
          <small className="n-amount">{money(price)}</small>
          {d.qty[name] > 0 && (
            <b className="e-badge" aria-hidden="true">
              {d.qty[name]}
            </b>
          )}
        </button>
      ))}
    </div>
  );
}

function Rows({ items, draft: { d, setQty } }: { items: Product[]; draft: DraftApi }) {
  return (
    <ul className="e-prods e-results">
      {items.map(([name, price]) => (
        <li key={name}>
          <p>
            {name}
            <small>{money(price)}</small>
          </p>
          <Stepper name={name} qty={d.qty[name] ?? 0} set={(n) => setQty(name, n)} />
        </li>
      ))}
    </ul>
  );
}

// Search across everything, or browse by group. Typing replaces the tiles with matching rows.
export function Explorar({ draft }: { draft: DraftApi }) {
  const [q, setQ] = useState("");
  const [group, setGroup] = useState(groups[0]);
  const searching = !!q.trim();
  const results = find(q);
  const items = group === "Frecuentes" ? frequent : catalog.filter(([, , c]) => c === group);
  return (
    <>
      <input
        className="e-in"
        type="search"
        autoComplete="off"
        aria-label="Buscar producto"
        placeholder={`Buscar entre ${catalog.length} productos`}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && results[0]) {
            e.preventDefault();
            draft.setQty(results[0][0], (draft.d.qty[results[0][0]] ?? 0) + 1);
          }
        }}
      />
      <div className="n-filter e-cats" role="group" aria-label="Categoría">
        {groups.map((g) => {
          const n = catalog.filter(([name, , c]) => c === g && draft.d.qty[name] > 0).length;
          return (
            <button
              key={g}
              aria-pressed={!searching && group === g}
              onClick={() => {
                setQ("");
                setGroup(g);
              }}
            >
              {g}
              {n > 0 && <span className="e-cat-n"> · {n}</span>}
            </button>
          );
        })}
      </div>
      {searching ? (
        results.length ? (
          <>
            <p className="e-hint">
              {results.length} {results.length === 1 ? "resultado" : "resultados"} · Enter agrega el
              primero
            </p>
            <Rows items={results} draft={draft} />
          </>
        ) : (
          <p className="h-empty">Nada coincide con «{q.trim()}».</p>
        )
      ) : (
        <Tiles items={items} draft={draft} />
      )}
    </>
  );
}
