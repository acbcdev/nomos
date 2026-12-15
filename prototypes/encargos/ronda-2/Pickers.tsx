import { useState } from "react";
import { money } from "../marco/demo";
import { catalog, Stepper, type DraftApi } from "../parts";

type Product = (typeof catalog)[number];
const norm = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const find = (q: string) => {
  const words = norm(q).split(/\s+/).filter(Boolean);
  return words.length ? catalog.filter(([n]) => words.every((w) => norm(n).includes(w))) : [];
};
const frequent = [
  "Pandebono",
  "Torta de zanahoria",
  "Croissant",
  "Brownie",
  "Termo de café",
  "Torta de cumpleaños (20 porciones)",
].map((n) => catalog.find(([name]) => name === n)!);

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

// Buscar: type to filter the whole catalog; the frequent ones sit there when the box is empty.
export function Buscar({ draft }: { draft: DraftApi }) {
  const [q, setQ] = useState("");
  const results = find(q);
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
      {q.trim() ? (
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
        <>
          <p className="e-hint">Frecuentes</p>
          <Tiles items={frequent} draft={draft} />
        </>
      )}
    </>
  );
}

// Categorías: browse by group, only that group's tiles are on screen.
const cats = [...new Set(catalog.map(([, , c]) => c))];
export function Categorias({ draft }: { draft: DraftApi }) {
  const [cat, setCat] = useState(cats[0]);
  return (
    <>
      <div className="n-filter e-cats" role="group" aria-label="Categoría">
        {cats.map((c) => {
          const n = catalog.filter(([name, , cc]) => cc === c && draft.d.qty[name] > 0).length;
          return (
            <button key={c} aria-pressed={cat === c} onClick={() => setCat(c)}>
              {c}
              {n > 0 && <span className="e-cat-n"> · {n}</span>}
            </button>
          );
        })}
      </div>
      <Tiles items={catalog.filter(([, , c]) => c === cat)} draft={draft} />
    </>
  );
}

// Escribir: «50 pandebono» + Enter. Quantity and product in one line, no pointer needed.
const parse = (text: string) => {
  const m = text.match(/^\s*(\d+)?\s*[x×]?\s*(.*)$/i)!;
  return { qty: Math.max(1, Math.min(999, Number(m[1]) || 1)), term: m[2] };
};
export function Escribir({ draft }: { draft: DraftApi }) {
  const [text, setText] = useState("");
  const [last, setLast] = useState("");
  const { qty, term } = parse(text);
  const matches = find(term).slice(0, 6);
  function add([name, price]: Product) {
    draft.setQty(name, (draft.d.qty[name] ?? 0) + qty);
    setLast(`${qty} × ${name} · ${money(qty * price)}`);
    setText("");
  }
  return (
    <>
      <input
        className="e-in"
        autoComplete="off"
        aria-label="Cantidad y producto"
        placeholder="50 pandebono"
        aria-describedby="e-write-help"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && matches[0]) {
            e.preventDefault();
            add(matches[0]);
          }
        }}
      />
      <p id="e-write-help" className="e-hint" role="status">
        {term.trim()
          ? matches.length
            ? `Enter agrega ${qty} × ${matches[0][0]} · ${money(qty * matches[0][1])}`
            : `Nada coincide con «${term.trim()}».`
          : last
            ? `Agregado: ${last}`
            : "Escribe cantidad y nombre: «50 pandebono», «3 zanahoria». Sin número agrega 1."}
      </p>
      {matches.length > 0 && (
        <ul className="e-sugg">
          {matches.map((p, i) => (
            <li key={p[0]}>
              <button onClick={() => add(p)} data-first={i === 0 || undefined}>
                <span>{p[0]}</span>
                <span className="n-amount">{money(p[1])}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
