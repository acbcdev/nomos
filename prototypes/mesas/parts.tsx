import { useState, type CSSProperties } from "react";
import { ArrowLeft, Minus, Search, X } from "lucide-react";
import { money } from "../marco/demo";
import { Charge, Receipt } from "../inicio/Cobro";
import { MesaGlyph, type Look } from "./glyphs";
import { areas, grid, kinds, tables } from "../inicio/seating";
import {
  attention,
  attentionOf,
  categories,
  frequent,
  order,
  products,
  readyUnits,
  totalOf,
  units,
  waiting,
  type Account,
  type Line,
  type Product,
  type Service,
} from "./model";

export function Badge({ service, account }: { service: Service; account: Account }) {
  const a = attention[attentionOf(account, service.payFirst)];
  return (
    <span className="n-state" data-tone={a.tone}>
      {a.label}
    </span>
  );
}

function tableState(service: Service, name: string) {
  const list = service.at(name);
  const first = order.find((o) => list.some((a) => attentionOf(a, service.payFirst) === o));
  return {
    list,
    first,
    state: !first ? "free" : first === "pay" ? "bill" : "busy",
    total: list.reduce((s, a) => s + totalOf(a), 0),
  };
}

export function Floor({
  service,
  look,
  onPick,
}: {
  service: Service;
  look: Look;
  onPick?: (id: number) => void;
}) {
  return (
    <div
      className="p-floor"
      data-select="estado"
      data-look={look}
      style={{ "--cols": areas.map((a) => `${grid(a).cols}fr`).join(" ") } as CSSProperties}
    >
      {areas.map((area, i) => (
        <section
          key={area}
          className="p-area"
          data-i={i}
          aria-label={area}
          style={{ "--c": grid(area).cols, "--r": grid(area).rows } as CSSProperties}
        >
          <p className="p-area-name">{area}</p>
          <ul>
            {tables
              .filter((t) => t.area === area)
              .map((table) => {
                const t = tableState(service, table.name);
                const active = service.selected?.table === table.name;
                return (
                  <li key={table.name} style={{ gridColumn: table.col, gridRow: table.row }}>
                    <button
                      className="t-sil"
                      data-kind={table.kind}
                      data-tone={!service.loading && t.first ? attention[t.first].tone : undefined}
                      data-state={service.loading ? "free" : t.state}
                      aria-pressed={active}
                      disabled={service.loading || (service.noCash && !t.list.length)}
                      aria-label={`${table.name}, ${kinds[table.kind].label.toLowerCase()}, ${
                        service.loading
                          ? "cargando"
                          : t.first
                            ? `${attention[t.first].label}, ${money(t.total)}`
                            : "libre"
                      }`}
                      onClick={() => {
                        if (active) return service.select(null);
                        const id = t.list[0]?.id ?? service.open(table.name);
                        if (id === undefined) return;
                        service.select(id);
                        onPick?.(id);
                      }}
                    >
                      <span className="t-sil-art">
                        <MesaGlyph kind={table.kind} look={look} />
                        <b>{table.name.slice(-2)}</b>
                      </span>
                      {service.loading ? (
                        <span className="m-ghost" />
                      ) : t.first ? (
                        <span className="t-state">
                          <span className="n-state" data-tone={attention[t.first].tone}>
                            {attention[t.first].label}
                          </span>
                          {t.total > 0 && <span className="n-amount">{money(t.total)}</span>}
                          <small>
                            {waiting(t.list[0].time)}
                            {t.list.length > 1 && ` · ${t.list.length} cuentas`}
                          </small>
                        </span>
                      ) : (
                        <small className="t-free">Libre</small>
                      )}
                    </button>
                  </li>
                );
              })}
          </ul>
        </section>
      ))}
    </div>
  );
}

// Search plus categories (chosen for Encargos): tiles alone do not scale with a large catalog.
export function Catalog({ service, id }: { service: Service; id: number }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("Frecuentes");
  const [asking, setAsking] = useState<Product | null>(null);
  const [amount, setAmount] = useState("");
  const q = query.trim().toLowerCase();
  const list = products.filter((p) =>
    q
      ? p.name.toLowerCase().includes(q)
      : category === "Frecuentes"
        ? frequent.includes(p.name)
        : p.category === category,
  );
  const add = (p: Product) => (p.byAmount ? (setAsking(p), setAmount("")) : service.stage(id, p));
  return (
    <div className="m-catalog">
      <label className="m-search">
        <Search size={16} strokeWidth={1.6} aria-hidden="true" />
        <input
          type="search"
          placeholder="Buscar producto"
          aria-label="Buscar producto"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && list[0]) add(list[0]);
          }}
        />
      </label>
      {!q && (
        <div className="m-cats" role="group" aria-label="Categoría">
          {categories.map((c) => (
            <button key={c} aria-pressed={category === c} onClick={() => setCategory(c)}>
              {c}
            </button>
          ))}
        </div>
      )}
      {list.length ? (
        <ul className="m-products">
          {list.map((p) => (
            <li key={p.name}>
              <button onClick={() => add(p)}>
                <span>{p.name}</span>
                <small className="n-amount">{p.byAmount ? "Por importe" : money(p.price)}</small>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="h-empty">Nada con «{query}» en el catálogo.</p>
      )}
      {asking && (
        <form
          className="m-amount"
          onSubmit={(e) => {
            e.preventDefault();
            if (!Number(amount)) return;
            service.stage(id, asking, Number(amount));
            setAsking(null);
          }}
        >
          <label htmlFor="m-amount">Importe de {asking.name}</label>
          <input
            id="m-amount"
            inputMode="numeric"
            autoFocus
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/\D/g, "").slice(0, 7))}
          />
          <button className="n-button" disabled={!Number(amount)}>
            Poner
          </button>
          <button type="button" className="m-link" onClick={() => setAsking(null)}>
            Descartar
          </button>
        </form>
      )}
    </div>
  );
}

// What is about to be added. Nothing reaches the account until confirmed: lines cannot be removed later.
export function Pending({ service, account }: { service: Service; account: Account }) {
  if (!account.draft.length) return null;
  const count = account.draft.reduce((s, d) => s + d.qty, 0);
  return (
    <div className="m-pending">
      <p className="m-label">Por agregar</p>
      <ul>
        {account.draft.map((d, i) => (
          <li key={`${d.name}-${i}`}>
            <button
              className="m-minus"
              aria-label={`Quitar uno de ${d.name}`}
              onClick={() => service.unstage(account.id, d.name, i)}
            >
              <Minus size={14} strokeWidth={2} aria-hidden="true" />
            </button>
            <span className="m-name">{d.byAmount ? d.name : `${d.qty} × ${d.name}`}</span>
            <span className="n-amount">{money(d.total)}</span>
          </li>
        ))}
      </ul>
      {service.error && (
        <p className="m-error" role="alert">
          {service.error}
        </p>
      )}
      <button className="n-primary m-wide" onClick={() => service.commit(account.id)}>
        {service.error ? "Reintentar" : `Agregar ${count} a la cuenta`}
      </button>
    </div>
  );
}

function LineRow({
  service,
  account,
  line,
  split,
}: {
  service: Service;
  account: Account;
  line: Line;
  split?: { on: boolean; toggle: () => void };
}) {
  const waiting = line.qty - line.ready - line.delivered;
  const blocked = service.payFirst && !account.paid;
  const step = blocked ? null : line.ready ? "deliver" : waiting ? "prepare" : null;
  const n = step === "deliver" ? line.ready : waiting;
  const run = (count?: number) =>
    step === "deliver"
      ? service.deliver(account.id, line.id, count)
      : service.prepare(account.id, line.id, count);
  const progress = [
    waiting && `${waiting} por preparar`,
    line.ready && `${line.ready} ${line.ready === 1 ? "lista" : "listas"}`,
    line.local && "sin sincronizar",
  ].filter(Boolean);
  return (
    <li className="m-line">
      {split && (
        <input
          type="checkbox"
          checked={split.on}
          onChange={split.toggle}
          aria-label={`Separar ${line.name}`}
        />
      )}
      <span className="m-name" title={line.name}>
        {line.byAmount ? line.name : `${line.qty} × ${line.name}`}
        <small>
          {progress.length ? progress.join(" · ") : service.tracking ? "Servido" : null}
        </small>
      </span>
      <span className="n-amount">{money(line.total)}</span>
      {step && !split && (
        <span className="m-steps">
          {n > 1 && (
            <button className="m-link" onClick={() => run(1)}>
              Solo 1
            </button>
          )}
          <button className="n-button" data-step={step} onClick={() => run()}>
            {step === "deliver" ? "Servir" : n > 1 ? "Listas" : "Lista"}
            {n > 1 ? ` ${n}` : ""}
          </button>
        </span>
      )}
    </li>
  );
}

export function Lines({ service, account }: { service: Service; account: Account }) {
  const [split, setSplit] = useState<number[] | null>(null);
  const [to, setTo] = useState("new");
  const others = service.at(account.table).filter((a) => a.id !== account.id && !a.paid);
  if (!account.lines.length)
    return account.draft.length ? null : (
      <p className="h-empty">Sin productos todavía. Agrega el primero.</p>
    );
  return (
    <div>
      <ul className="m-lines">
        {account.lines.map((l) => (
          <LineRow
            key={l.id}
            service={service}
            account={account}
            line={l}
            split={
              split
                ? {
                    on: split.includes(l.id),
                    toggle: () =>
                      setSplit(
                        split.includes(l.id) ? split.filter((i) => i !== l.id) : [...split, l.id],
                      ),
                  }
                : undefined
            }
          />
        ))}
      </ul>
      {!account.paid &&
        (split ? (
          <div className="m-split">
            <label>
              Pasar a
              <select value={to} onChange={(e) => setTo(e.target.value)}>
                <option value="new">Cuenta nueva en {account.table}</option>
                {others.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
            <button
              className="n-button"
              disabled={!split.length}
              onClick={() => {
                service.move(account.id, split, to === "new" ? "new" : Number(to));
                setSplit(null);
              }}
            >
              Trasladar {split.length || ""}
            </button>
            <button className="m-link" onClick={() => setSplit(null)}>
              Listo
            </button>
          </div>
        ) : (
          <button className="m-link m-split-start" onClick={() => setSplit([])}>
            Separar productos
          </button>
        ))}
    </div>
  );
}

export function Tabs({ service, account }: { service: Service; account: Account }) {
  return (
    <div className="m-tabs" role="group" aria-label="Cuentas de la mesa">
      {service.at(account.table).map((a) => (
        <button
          key={a.id}
          title={a.name}
          aria-pressed={a.id === account.id}
          onClick={() => service.select(a.id)}
        >
          {a.name}
        </button>
      ))}
      {!service.noCash && (
        <button className="m-link" onClick={() => service.open(account.table)}>
          + Otra cuenta
        </button>
      )}
    </div>
  );
}

// Totals and the one next step of the account.
export function Footing({ service, account }: { service: Service; account: Account }) {
  const [reason, setReason] = useState<string | null>(null);
  const total = totalOf(account);
  const pending = units(account);
  const mustDeliver = !service.payFirst && pending > 0;
  if (!account.lines.length) {
    if (account.draft.length) return null;
    return reason === null ? (
      <button className="m-link" onClick={() => setReason("")}>
        Cancelar cuenta sin cobro
      </button>
    ) : (
      <form
        className="m-amount"
        onSubmit={(e) => {
          e.preventDefault();
          if (reason.trim()) service.cancel(account.id);
        }}
      >
        <label htmlFor="m-reason">Motivo</label>
        <input
          id="m-reason"
          autoFocus
          maxLength={500}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
        <button className="n-button" disabled={!reason.trim()}>
          Cancelar cuenta
        </button>
      </form>
    );
  }
  return (
    <div className="m-footing">
      <p className="n-total">
        {account.paid ? "Cobrado" : "Total"} <span className="n-amount">{money(total)}</span>
      </p>
      {!account.paid && (
        <>
          <button
            className={account.draft.length ? "n-button m-wide" : "n-primary m-wide"}
            disabled={mustDeliver || service.noCash || account.draft.length > 0}
            onClick={() => service.pay(account.id)}
          >
            Cobrar {money(total)}
          </button>
          {mustDeliver && (
            <p className="m-why">
              Falta servir {pending} antes de cobrar.
              {readyUnits(account) === pending && (
                <button className="m-link" onClick={() => service.deliver(account.id, null)}>
                  Servir todo
                </button>
              )}
            </p>
          )}
          {service.payFirst && <p className="m-why">Se cobra antes de preparar.</p>}
        </>
      )}
    </div>
  );
}

export function Head({
  service,
  account,
  back,
}: {
  service: Service;
  account: Account;
  back?: boolean;
}) {
  const Icon = back ? ArrowLeft : X;
  return (
    <header className="m-head">
      {back && (
        <button
          className="n-icon"
          aria-label="Volver a las mesas"
          onClick={() => service.select(null)}
        >
          <Icon size={18} strokeWidth={1.6} aria-hidden="true" />
        </button>
      )}
      <div>
        <h2>{account.table}</h2>
        <p className="n-eyebrow">
          Desde las {account.time} · <Badge service={service} account={account} />
        </p>
      </div>
      {!back && (
        <button className="n-icon" aria-label="Cerrar cuenta" onClick={() => service.select(null)}>
          <Icon size={18} strokeWidth={1.6} aria-hidden="true" />
        </button>
      )}
    </header>
  );
}

// Charge sheet, receipt and toast live at page level, shared by every variant.
export function Overlays({ service }: { service: Service }) {
  const a = service.paying;
  const share = a && service.share;
  return (
    <div className="m-overlays">
      {a && (
        <Charge
          salon={service.cashier}
          target={{
            name: share
              ? `${a.name} · persona ${share.index + 1} de ${share.parts.length}`
              : `${a.table} · ${a.name}`,
            code: String(a.id),
            lines: a.lines.map((l) => [l.name, l.total]),
            total: share ? share.parts[share.index].total : totalOf(a),
          }}
          onBack={() => service.pay(null)}
        />
      )}
      {service.receipt && (
        <Receipt salon={{ receipt: service.receipt, clearReceipt: service.clearReceipt }} />
      )}
      <p className="h-toast" role="status">
        {service.message}
      </p>
    </div>
  );
}
