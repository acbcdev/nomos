import { useRef, useState } from "react";
import { matches, qtyText, type Item } from "../data";
import { Admin, Ficha, Head, MoveDialog, MoveRow, type Request, type VariantProps } from "../parts";

// Plano: stock as a floor of tiles, like the table plan in Mesas. Two regions (ingredients, finished
// products); an empty tile is dashed and amber, the chosen one takes the ficha on the right.
function Tile({
  item,
  selected,
  dim,
  onPick,
}: {
  item: Item;
  selected: boolean;
  dim: boolean;
  onPick: () => void;
}) {
  const waiting = item.moves.filter((m) => m.pending);
  return (
    <button
      type="button"
      className="i-tile"
      data-out={item.qty === 0 || undefined}
      data-dim={dim || undefined}
      aria-pressed={selected}
      onClick={onPick}
    >
      <span className="i-tile-name">{item.name}</span>
      <span className="i-tile-qty n-amount">
        {item.qty === 0 ? "Agotado" : qtyText(item.qty, item.unit)}
      </span>
      <span className="i-tile-note">
        {waiting.length > 0
          ? `${waiting.length} por sincronizar`
          : item.qty === 0
            ? "Por reponer"
            : " "}
      </span>
    </button>
  );
}

export function Plano({ stock, perms, online }: VariantProps) {
  const [admin, setAdmin] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [request, setRequest] = useState<Request>(null);
  const side = useRef<HTMLElement>(null);
  const { items, out, pending } = stock;
  const item = items.find((i) => i.id === selected);
  const regions = [
    ["Ingredientes", items.filter((i) => !i.finished && matches(i, query))],
    ["Productos terminados", items.filter((i) => i.finished && matches(i, query))],
  ] as const;

  // Narrow screens stack the ficha under the tiles: bring it into view so the tap visibly does something.
  function pick(id: string) {
    setSelected(selected === id ? null : id);
    if (selected !== id && matchMedia("(max-width: 56rem)").matches)
      requestAnimationFrame(() =>
        side.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
      );
  }

  if (admin)
    return (
      <div className="n-page">
        <Admin onBack={() => setAdmin(false)} />
      </div>
    );
  return (
    <div className="n-page">
      <Head perms={perms} admin={() => setAdmin(true)} />
      <div className="i-panel">
        <section aria-label="Existencias">
          <div className="i-bar">
            <input
              className="i-in i-search i-search-full"
              type="search"
              aria-label="Buscar artículo"
              placeholder="Buscar artículo…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <p className="n-help">
              <b>{out.length}</b> por reponer · <b>{items.length - out.length}</b> con existencias
            </p>
          </div>
          {regions.map(([name, list]) => (
            <section key={name} className="i-region" aria-label={name}>
              <h2 className="i-region-name">
                {name} <span className="n-count">{list.length}</span>
              </h2>
              {list.length === 0 ? (
                <p className="i-empty">Sin resultados.</p>
              ) : (
                <div className="i-tiles">
                  {list.map((i) => (
                    <Tile
                      key={i.id}
                      item={i}
                      selected={selected === i.id}
                      dim={selected !== null && selected !== i.id}
                      onPick={() => pick(i.id)}
                    />
                  ))}
                </div>
              )}
            </section>
          ))}
        </section>

        <aside
          ref={side}
          className="i-side"
          aria-label={item ? `Ficha de ${item.name}` : "Resumen de Inventario"}
        >
          {item ? (
            <Ficha
              item={item}
              stock={stock}
              perms={perms}
              online={online}
              onRequest={(mode) => setRequest({ mode, item })}
            />
          ) : (
            <div className="i-resumen">
              <p className="n-eyebrow">Por sincronizar</p>
              {pending.length === 0 ? (
                <p className="n-help">Todo está sincronizado.</p>
              ) : (
                <ul className="i-moves">
                  {pending.map(({ item: i, move }) => (
                    <MoveRow
                      key={move.id}
                      move={move}
                      item={i}
                      online={online}
                      onSync={() => stock.sync(i.id, move.id)}
                    />
                  ))}
                </ul>
              )}
              <p className="n-help">Toca un artículo para ver su saldo y sus movimientos.</p>
            </div>
          )}
        </aside>
      </div>
      <MoveDialog
        request={request}
        onClose={() => setRequest(null)}
        stock={stock}
        online={online}
      />
    </div>
  );
}
