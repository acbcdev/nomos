import { useState, type ReactNode } from "react";
import { money } from "../marco/demo";
import {
  dayLabel,
  matches,
  entryKinds,
  qtyText,
  recency,
  signed,
  timeOf,
  type Item,
  type Move,
  type Stock,
} from "./data";

// Shared by the three Diario riffs. A row leads with the article (what you look for), then what happened.
export type Entry = { item: Item; move: Move };
export const entriesOf = (items: Item[]): Entry[] =>
  items
    .flatMap((item) => item.moves.map((move) => ({ item, move })))
    .sort((a, b) => recency(b.move.at) - recency(a.move.at));

export const isEntry = ({ move }: Entry) => entryKinds.includes(move.kind);
export const spentOf = (list: Entry[]) =>
  list.filter(isEntry).reduce((sum, { move }) => sum + (move.amount ?? 0), 0);

export function LedgerRow({
  entry: { item, move },
  online,
  onSync,
}: {
  entry: Entry;
  online: boolean;
  onSync: () => void;
}) {
  const detail = [move.kind, move.reason ?? move.who, move.amount ? money(move.amount) : ""]
    .filter(Boolean)
    .join(" · ");
  return (
    <li
      className="d-row"
      data-pending={move.pending || undefined}
      data-new={move.at === "Ahora" || undefined}
    >
      <time className="d-time">{timeOf(move.at)}</time>
      <span className="d-what">
        <b>{item.name}</b>
        <small>{detail}</small>
      </span>
      <span className="d-qty n-amount">{signed(move.qty, item.unit)}</span>
      <span className="d-state">
        {move.pending && (
          <>
            <span className="n-state" data-tone="warn">
              Por sincronizar
            </span>
            <button type="button" className="d-link" disabled={!online} onClick={onSync}>
              {online ? "Sincronizar" : "Sin conexión"}
            </button>
          </>
        )}
      </span>
    </li>
  );
}

export function DayList({
  entries,
  stock,
  online,
  empty = "Sin movimientos.",
}: {
  entries: Entry[];
  stock: Stock;
  online: boolean;
  empty?: string;
}) {
  if (!entries.length) return <p className="i-empty">{empty}</p>;
  return (
    <ul className="d-rows">
      {entries.map((entry) => (
        <LedgerRow
          key={entry.move.id}
          entry={entry}
          online={online}
          onSync={() => stock.sync(entry.item.id, entry.move.id)}
        />
      ))}
    </ul>
  );
}

// Days present in the ledger, oldest first, with their entries.
export function byDay(entries: Entry[]) {
  const days = new Map<string, Entry[]>();
  for (const e of entries)
    days.set(dayLabel(e.move.at), [...(days.get(dayLabel(e.move.at)) ?? []), e]);
  return [...days].reverse();
}

// One-line strip: every pending entry in one tap.
export function SyncStrip({ stock, online }: { stock: Stock; online: boolean }) {
  const { pending } = stock;
  if (!pending.length) return null;
  return (
    <p className="i-strip">
      <span className="n-state" data-tone="warn">
        {pending.length} {pending.length === 1 ? "entrada" : "entradas"} por sincronizar
      </span>
      <button
        type="button"
        className="n-button"
        disabled={!online}
        onClick={() => pending.forEach(({ item, move }) => stock.sync(item.id, move.id))}
      >
        {online ? "Sincronizar todo" : "Sin conexión"}
      </button>
    </p>
  );
}

// Balances stay one tap away, not on screen: the ledger is the page.
export function Saldos({ items }: { items: Item[] }) {
  return (
    <details className="d-saldos">
      <summary>Saldos de {items.length} artículos</summary>
      <ul>
        {[...items]
          .sort((a, b) => Number(b.qty === 0) - Number(a.qty === 0))
          .map((i) => (
            <li key={i.id} data-out={i.qty === 0 || undefined}>
              <span>{i.name}</span>
              <span className="n-amount">{i.qty === 0 ? "Agotado" : qtyText(i.qty, i.unit)}</span>
            </li>
          ))}
      </ul>
    </details>
  );
}

// The right-hand list of the Diario family: balances, empty ones first, grouped. `row` decides what a row does.
export function SaldoList({ items, row }: { items: Item[]; row: (item: Item) => ReactNode }) {
  const [query, setQuery] = useState("");
  const shown = items.filter((i) => matches(i, query));
  const groups = [
    ["Por reponer", shown.filter((i) => i.qty === 0)],
    ["Con existencias", shown.filter((i) => i.qty > 0)],
  ] as const;
  return (
    <div className="d-saldolist">
      <input
        className="i-in i-search i-search-full"
        type="search"
        aria-label="Buscar artículo"
        placeholder="Buscar artículo…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {groups.map(
        ([name, list]) =>
          list.length > 0 && (
            <section key={name} aria-label={name}>
              <p className="n-eyebrow">
                {name} <span className="n-count">{list.length}</span>
              </p>
              <ul>
                {list.map((i) => (
                  <li key={i.id} data-out={i.qty === 0 || undefined}>
                    {row(i)}
                  </li>
                ))}
              </ul>
            </section>
          ),
      )}
      {shown.length === 0 && <p className="i-empty">No encontramos artículos.</p>}
    </div>
  );
}

export function SaldoLine({ item }: { item: Item }) {
  return (
    <>
      <span className="d-s-name">{item.name}</span>
      <span className="n-amount d-s-qty">
        {item.qty === 0 ? "Agotado" : qtyText(item.qty, item.unit)}
      </span>
    </>
  );
}

// Day sections, newest first, for a list of entries.
export function Days({
  entries,
  stock,
  online,
  empty,
}: {
  entries: Entry[];
  stock: Stock;
  online: boolean;
  empty?: string;
}) {
  if (!entries.length) return <p className="i-empty">{empty ?? "Sin movimientos."}</p>;
  return (
    <>
      {byDay(entries)
        .reverse()
        .map(([day, list]) => (
          <section key={day} className="d-day" aria-label={day}>
            <h2>
              {day} <span className="n-count">{list.length}</span>
            </h2>
            <DayList entries={list} stock={stock} online={online} />
          </section>
        ))}
    </>
  );
}
