// Sidebar round: same account, four ways of taking the order. Reuses the pieces in parts.tsx.
import { useState } from "react";
import { Pencil, Search } from "lucide-react";
import { tables } from "../inicio/seating";
import { money } from "../marco/demo";
import { Catalog, Footing, Head, Lines, Pending, Tabs } from "./parts";
import {
  attention,
  attentionOf,
  categories,
  order as urgency,
  frequent,
  products,
  readyUnits,
  totalOf,
  units as unitsLeft,
  type Account,
  type Product,
  type Service,
} from "./model";

export type SideProps = { service: Service; account: Account };

const canOrder = ({ service, account }: SideProps) => !account.paid && !service.noCash;
const draftCount = (a: Account) => a.draft.reduce((s, d) => s + d.qty, 0);
const unitCount = (a: Account) => a.lines.reduce((s, l) => s + l.qty, 0);
const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

function Top({ service, account }: SideProps) {
  return (
    <>
      <Head service={service} account={account} />
      <Tabs service={service} account={account} />
    </>
  );
}

function Dock({ service, account }: SideProps) {
  return (
    <div className="m-dock">
      <Pending service={service} account={account} />
      {!account.draft.length && <Footing service={service} account={account} />}
    </div>
  );
}

export function Actual({ service, account }: SideProps) {
  return (
    <div className="m-card">
      <Top service={service} account={account} />
      <Lines service={service} account={account} />
      {canOrder({ service, account }) && <Catalog service={service} id={account.id} />}
      <Dock service={service} account={account} />
    </div>
  );
}

// One job at a time: take the order, or look after the account.
export function Modos({ service, account }: SideProps) {
  const order = canOrder({ service, account });
  const [mode, setMode] = useState(account.lines.length ? "cuenta" : "anotar");
  const shown = order ? mode : "cuenta";
  const ready = readyUnits(account);
  return (
    <div className="m-card s-col">
      <Top service={service} account={account} />
      {order && (
        <div className="s-modes" role="group" aria-label="Modo">
          <button aria-pressed={shown === "anotar"} onClick={() => setMode("anotar")}>
            Anotar
          </button>
          <button aria-pressed={shown === "cuenta"} onClick={() => setMode("cuenta")}>
            Cuenta{unitCount(account) > 0 && ` · ${unitCount(account)}`}
            {ready > 0 && <span className="s-dot" aria-label={`${ready} por servir`} />}
          </button>
        </div>
      )}
      <div className="s-scroll" key={shown}>
        {shown === "anotar" ? (
          <Catalog service={service} id={account.id} />
        ) : (
          <Lines service={service} account={account} />
        )}
      </div>
      {shown === "anotar" ? (
        account.draft.length > 0 && (
          <div className="m-dock">
            <Pending service={service} account={account} />
          </div>
        )
      ) : (
        <Dock service={service} account={account} />
      )}
    </div>
  );
}

// The panel is the ticket. One line to write on: "2 latte", or "pan 8000" for sales by amount.
export function Comanda({ service, account }: SideProps) {
  const [text, setText] = useState("");
  const [, qty, rest, amount] = /^(\d{1,2}\s+)?(.*?)(\s+\d{3,7})?$/.exec(text.trim())!;
  const query = plain(rest ?? "");
  const matches = query
    ? products.filter((p) => plain(p.name).includes(query)).slice(0, 4)
    : products.filter((p) => frequent.includes(p.name));
  const add = (p: Product) => {
    if (p.byAmount) {
      if (!amount) return setText(`${p.name} `);
      service.stage(account.id, p, Number(amount));
    } else {
      for (let i = 0; i < Number(qty ?? 1); i++) service.stage(account.id, p);
    }
    setText("");
  };
  return (
    <div className="m-card s-col">
      <Top service={service} account={account} />
      <div className="s-scroll">
        <Lines service={service} account={account} />
      </div>
      <Dock service={service} account={account} />
      {canOrder({ service, account }) && (
        <form
          className="s-write"
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim() && matches[0]) add(matches[0]);
          }}
        >
          <ul className="s-chips" aria-label={query ? "Coincidencias" : "Frecuentes"}>
            {matches.map((p, i) => (
              <li key={p.name}>
                <button
                  type="button"
                  data-first={query && i === 0 ? "" : undefined}
                  onClick={() => add(p)}
                >
                  {p.name}
                </button>
              </li>
            ))}
            {!matches.length && <li className="m-why">Nada con «{rest}».</li>}
          </ul>
          <input
            aria-label="Anotar producto"
            placeholder="Anotar: 2 latte"
            enterKeyHint="done"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          {matches[0]?.byAmount && query && !amount && (
            <p className="m-why">Escribe el importe después del nombre.</p>
          )}
        </form>
      )}
    </div>
  );
}

// Narrow screens stack the floor above the panel; this switches table without scrolling back up.
function TablePicker({ service, account }: SideProps) {
  return (
    <ul className="s-tables" aria-label="Cambiar de mesa">
      {tables
        .toSorted((a, b) => a.name.localeCompare(b.name))
        .map(({ name }) => {
          const list = service.at(name);
          const first = urgency.find((o) =>
            list.some((a) => attentionOf(a, service.payFirst) === o),
          );
          return (
            <li key={name}>
              <button
                aria-pressed={name === account.table}
                aria-label={`${name}, ${first ? attention[first].label : "libre"}`}
                data-tone={first ? attention[first].tone : undefined}
                disabled={service.noCash && !list.length}
                onClick={() => {
                  const id = list[0]?.id ?? service.open(name);
                  if (id !== undefined) service.select(id);
                }}
              >
                {name.slice(-2)}
              </button>
            </li>
          );
        })}
    </ul>
  );
}

// Every account of the table at a glance: who, how much, and whether it is paid.
function Accounts({ service, account }: SideProps) {
  const [editing, setEditing] = useState(false);
  const list = service.at(account.table);
  const owed = list
    .filter((a) => !a.paid)
    .reduce(
      (sum, a) =>
        sum + totalOf(a) - (a.parts ?? []).reduce((s, p) => s + (p.method ? p.total : 0), 0),
      0,
    );
  const editable = !account.paid && !service.noCash;
  return (
    <div>
      {list.length > 1 && (
        <p className="s-owed">
          {list.length} cuentas · por cobrar <span className="n-amount">{money(owed)}</span>
        </p>
      )}
      <div className="s-accounts" role="group" aria-label="Cuentas de la mesa">
        {list.map((a) => {
          const selected = a.id === account.id;
          const amount = (
            <small className="n-amount">
              {money(totalOf(a))}
              {a.paid && " · pagada"}
            </small>
          );
          // The selected card is renamed in place: leaving the field saves, Escape restores.
          return selected && editing ? (
            <span key={a.id} className="s-editing">
              <span className="s-title">
                {/* The wrapper mirrors the text, so the field is exactly as wide as the name. */}
                <span className="s-field" data-value={a.name}>
                  <input
                    aria-label="Nombre de la cuenta"
                    size={1}
                    autoFocus
                    maxLength={80}
                    enterKeyHint="done"
                    defaultValue={a.name}
                    onFocus={(e) => e.target.select()}
                    onInput={(e) => {
                      e.currentTarget.parentElement!.dataset.value = e.currentTarget.value;
                    }}
                    onBlur={(e) => {
                      const name = e.target.value.trim();
                      if (name) service.rename(a.id, name);
                      setEditing(false);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") e.currentTarget.value = a.name;
                      if (e.key === "Escape" || e.key === "Enter") e.currentTarget.blur();
                    }}
                  />
                </span>
                <Pencil size={12} aria-hidden="true" />
              </span>
              {amount}
            </span>
          ) : (
            <button
              key={a.id}
              title={selected && editable ? "Cambiar nombre" : a.name}
              aria-pressed={selected}
              onClick={() => (selected ? setEditing(editable) : service.select(a.id))}
            >
              <span className="s-title">
                <span>{a.name}</span>
                {selected && editable && (
                  <Pencil size={12} strokeWidth={1.8} aria-label="Cambiar nombre" />
                )}
              </span>
              {amount}
            </button>
          );
        })}
        {!service.noCash && (
          <button className="s-new" onClick={() => service.open(account.table)}>
            + Cuenta
          </button>
        )}
      </div>
    </div>
  );
}

// Starting point of a split: whole units, dearest first, each to whichever side owes less.
function halves(lines: Account["lines"]) {
  const units: Record<number, number> = {};
  let stays = 0;
  let leaves = 0;
  lines
    .flatMap((l) => {
      const qty = l.byAmount ? 1 : l.qty;
      return Array.from({ length: qty }, () => ({ id: l.id, price: l.total / qty }));
    })
    .sort((a, b) => b.price - a.price)
    .forEach(({ id, price }) => {
      if (stays <= leaves) stays += price;
      else {
        leaves += price;
        units[id] = (units[id] ?? 0) + 1;
      }
    });
  return units;
}

// The account stays whole; each person pays an equal share with their own method.
function Equal({ service, account, close }: SideProps & { close: () => void }) {
  const [people, setPeople] = useState(2);
  const total = totalOf(account);
  // Whole pesos: the first shares absorb the remainder.
  const parts =
    account.parts ??
    Array.from({ length: people }, (_, i) => ({
      total: Math.floor(total / people) + (i < total % people ? 1 : 0),
      method: undefined,
    }));
  const owed = parts.filter((p) => !p.method).reduce((s, p) => s + p.total, 0);
  const pending = service.payFirst ? 0 : unitsLeft(account);
  return (
    <>
      <div className="s-scroll">
        {!account.parts && (
          <div className="s-people">
            <span>Personas</span>
            <button
              className="m-minus"
              aria-label="Una persona menos"
              disabled={people <= 2}
              onClick={() => setPeople(people - 1)}
            >
              −
            </button>
            <b aria-live="polite">{people}</b>
            <button
              className="m-minus"
              aria-label="Una persona más"
              disabled={people >= 20}
              onClick={() => setPeople(people + 1)}
            >
              +
            </button>
          </div>
        )}
        <ul>
          {parts.map((p, i) => (
            <li key={i} className="s-item">
              <span className="s-name">
                <span>Persona {i + 1}</span>
                <small className="n-amount">{money(p.total)}</small>
              </span>
              {p.method ? (
                <span className="n-state" data-tone="ok">
                  {p.method}
                </span>
              ) : (
                <button
                  className="n-button"
                  disabled={pending > 0 || service.noCash}
                  onClick={() => service.payShare(account.id, parts, i)}
                >
                  Cobrar
                </button>
              )}
            </li>
          ))}
        </ul>
      </div>
      <div className="m-dock">
        <p className="s-owed">
          Falta por cobrar <span className="n-amount">{money(owed)}</span>
        </p>
        {pending > 0 && (
          <p className="m-why">
            Falta servir {pending} antes de cobrar.
            {readyUnits(account) === pending && (
              <button className="m-link" onClick={() => service.deliver(account.id, null)}>
                Servir todo
              </button>
            )}
          </p>
        )}
        {!account.parts && (
          <button className="m-link" onClick={close}>
            Cancelar
          </button>
        )}
      </div>
    </>
  );
}

// Equal shares by default; moving products to another account is the other way to split.
function Divide({ service, account, close }: SideProps & { close: () => void }) {
  const [byProduct, setByProduct] = useState(false);
  const canMove = !account.parts && unitCount(account) > 1;
  return (
    <>
      {canMove && (
        <div className="s-modes" role="group" aria-label="Cómo dividir">
          <button aria-pressed={!byProduct} onClick={() => setByProduct(false)}>
            Partes iguales
          </button>
          <button aria-pressed={byProduct} onClick={() => setByProduct(true)}>
            Por productos
          </button>
        </div>
      )}
      {byProduct ? (
        <Split service={service} account={account} close={close} />
      ) : (
        <Equal service={service} account={account} close={close} />
      )}
    </>
  );
}

// Pick how many units of each product leave this account, and where they go.
function Split({ service, account, close }: SideProps & { close: () => void }) {
  const [units, setUnits] = useState(() => halves(account.lines));
  const [to, setTo] = useState<number | "new">("new");
  const others = service.at(account.table).filter((a) => a.id !== account.id && !a.paid);
  const picked = account.lines.filter((l) => units[l.id]);
  const count = picked.reduce((s, l) => s + (l.byAmount ? 1 : units[l.id]), 0);
  const amount = picked.reduce(
    (s, l) => s + (l.byAmount ? l.total : Math.floor((l.total * units[l.id]) / l.qty)),
    0,
  );
  // Moving everything into a new account would only rename this one.
  const everything = account.lines.every((l) => units[l.id] === (l.byAmount ? 1 : l.qty));
  const set = (id: number, n: number) => setUnits({ ...units, [id]: n });
  return (
    <>
      <div className="s-scroll">
        <h3 className="m-label s-cat">¿Qué pasa a otra cuenta?</h3>
        <ul>
          {account.lines.map((l) => {
            const n = units[l.id] ?? 0;
            const max = l.byAmount ? 1 : l.qty;
            return (
              <li key={l.id} className="s-item" data-on={n ? "" : undefined}>
                <span className="s-name">
                  <span>{l.name}</span>
                  <small className="n-amount">
                    {l.byAmount ? money(l.total) : `${l.qty} · ${money(l.total)}`}
                  </small>
                </span>
                <button
                  className="m-minus"
                  aria-label={`Dejar uno de ${l.name}`}
                  disabled={!n}
                  onClick={() => set(l.id, n - 1)}
                >
                  −
                </button>
                <b aria-live="polite">{n}</b>
                <button
                  className="m-minus"
                  aria-label={`Pasar uno de ${l.name}`}
                  disabled={n >= max}
                  onClick={() => set(l.id, n + 1)}
                >
                  +
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      <div className="m-dock">
        <div className="s-chips" role="group" aria-label="Pasar a">
          <button aria-pressed={to === "new"} onClick={() => setTo("new")}>
            Cuenta nueva
          </button>
          {others.map((a) => (
            <button
              key={a.id}
              title={a.name}
              aria-pressed={to === a.id}
              onClick={() => setTo(a.id)}
            >
              {a.name}
            </button>
          ))}
        </div>
        <p className="s-owed">
          Queda en esta cuenta <span className="n-amount">{money(totalOf(account) - amount)}</span>
        </p>
        <button
          className="n-primary m-wide"
          disabled={!count || (to === "new" && everything)}
          onClick={() => {
            service.move(
              account.id,
              picked.map((l) => l.id),
              to,
              Object.fromEntries(picked.filter((l) => !l.byAmount).map((l) => [l.id, units[l.id]])),
            );
            close();
          }}
        >
          {count ? `Pasar ${count} · ${money(amount)}` : "Elige qué pasar"}
        </button>
        <button className="m-link" onClick={close}>
          Cancelar
        </button>
      </div>
    </>
  );
}

// The menu is the panel: count on each product, the account folds into one line.
export function Carta({ service, account }: SideProps) {
  const order = canOrder({ service, account });
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState("");
  const [amount, setAmount] = useState("");
  const [query, setQuery] = useState("");
  const [splitting, setSplitting] = useState(false);
  const matches = products.filter((p) => plain(p.name).includes(plain(query.trim())));
  const shown = open || !order;
  const ready = readyUnits(account);
  const count = draftCount(account);
  const draftTotal = account.draft.reduce((s, d) => s + d.total, 0);
  return (
    <div className="m-card s-col s-carta">
      <TablePicker service={service} account={account} />
      <Head service={service} account={account} />
      <Accounts service={service} account={account} />
      {splitting || (account.parts && !account.paid) ? (
        <Divide service={service} account={account} close={() => setSplitting(false)} />
      ) : (
        <>
          {account.lines.length > 0 && (
            <div className="s-summary">
              <button aria-expanded={shown} disabled={!order} onClick={() => setOpen(!open)}>
                <span>
                  {shown ? "▾" : "▸"} En la cuenta · {unitCount(account)}
                </span>
                <span className="n-amount">{money(totalOf(account))}</span>
              </button>
              {order && account.lines.length > 0 && (
                <button className="n-button" onClick={() => setSplitting(true)}>
                  Dividir
                </button>
              )}
              {ready > 0 && !shown && (
                <button className="n-button" onClick={() => service.deliver(account.id, null)}>
                  Servir {ready}
                </button>
              )}
            </div>
          )}
          {!shown && (
            <label className="m-search">
              <Search size={16} strokeWidth={1.6} aria-hidden="true" />
              <input
                type="search"
                placeholder="Buscar producto"
                aria-label="Buscar producto"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
          )}
          <div className="s-scroll">
            {shown ? (
              <Lines service={service} account={account} />
            ) : !matches.length ? (
              <p className="h-empty">Nada con «{query}» en el catálogo.</p>
            ) : (
              categories
                .slice(1)
                .filter((c) => matches.some((p) => p.category === c))
                .map((category) => (
                  <section key={category}>
                    <h3 className="m-label s-cat">{category}</h3>
                    <ul>
                      {matches
                        .filter((p) => p.category === category)
                        .map((p) => {
                          const mine = account.draft.filter((d) => d.name === p.name);
                          const n = mine.reduce((s, d) => s + d.qty, 0);
                          const index = account.draft.findLastIndex((d) => d.name === p.name);
                          const add = () =>
                            p.byAmount
                              ? (setAsking(p.name), setAmount(""))
                              : service.stage(account.id, p);
                          return (
                            <li key={p.name} className="s-item" data-on={n ? "" : undefined}>
                              <button className="s-name" onClick={add}>
                                <span>{p.name}</span>
                                <small className="n-amount">
                                  {p.byAmount ? "Por importe" : money(p.price)}
                                </small>
                              </button>
                              {n > 0 && (
                                <>
                                  <button
                                    className="m-minus"
                                    aria-label={`Quitar uno de ${p.name}`}
                                    onClick={() => service.unstage(account.id, p.name, index)}
                                  >
                                    −
                                  </button>
                                  <b aria-live="polite">{n}</b>
                                </>
                              )}
                              <button
                                className="m-minus"
                                aria-label={`Agregar ${p.name}`}
                                onClick={add}
                              >
                                +
                              </button>
                              {asking === p.name && (
                                <form
                                  className="m-amount"
                                  onSubmit={(e) => {
                                    e.preventDefault();
                                    if (!Number(amount)) return;
                                    service.stage(account.id, p, Number(amount));
                                    setAsking("");
                                  }}
                                >
                                  <input
                                    aria-label={`Importe de ${p.name}`}
                                    inputMode="numeric"
                                    autoFocus
                                    value={amount}
                                    onChange={(e) =>
                                      setAmount(e.target.value.replace(/\D/g, "").slice(0, 7))
                                    }
                                  />
                                  <button className="n-button" disabled={!Number(amount)}>
                                    Poner
                                  </button>
                                </form>
                              )}
                            </li>
                          );
                        })}
                    </ul>
                  </section>
                ))
            )}
          </div>
          <div className="m-dock">
            {count > 0 ? (
              <div>
                {service.error && (
                  <p className="m-error" role="alert">
                    {service.error}
                  </p>
                )}
                <button className="n-primary m-wide" onClick={() => service.commit(account.id)}>
                  {service.error ? "Reintentar" : `Agregar ${count} · ${money(draftTotal)}`}
                </button>
              </div>
            ) : (
              <Footing service={service} account={account} />
            )}
          </div>
        </>
      )}
    </div>
  );
}
