import { useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { money } from "../marco/demo";
import { Charge, Receipt } from "../inicio/Cobro";
import { grouped, type Start } from "./data";

export const digits = (value: string) => value.replace(/\D/g, "").replace(/^0+/, "").slice(0, 7);

export function MoneyInput({
  id,
  value,
  onChange,
  placeholder = "$ 0",
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <input
      id={id}
      className="i-in n-amount"
      inputMode="numeric"
      autoComplete="off"
      placeholder={placeholder}
      value={value ? money(Number(value)) : ""}
      onChange={(e) => onChange(digits(e.target.value))}
    />
  );
}

export function ErrorText({ text }: { text: string }) {
  return (
    <p className="n-help p-error" data-error role="alert">
      {text}
    </p>
  );
}

// Name + price, one row, Enter adds and keeps typing.
export function AddProduct({
  s,
  onAdded,
}: {
  s: Start;
  onAdded?: (name: string, price: number) => void;
}) {
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [byAmount, setByAmount] = useState(false);
  const [error, setError] = useState("");
  function submit(e: FormEvent) {
    e.preventDefault();
    const amount = byAmount ? 0 : Number(price);
    const failed = s.addProduct(name, amount, byAmount);
    setError(failed ?? "");
    if (failed) return;
    onAdded?.(name.trim(), amount);
    setName("");
    setPrice("");
    setByAmount(false);
    (e.currentTarget as HTMLFormElement).querySelector("input")?.focus();
  }
  return (
    <form className="p-add" onSubmit={submit} noValidate>
      <div className="p-add-row">
        <label>
          <span className="i-label">Producto</span>
          <input
            className="i-in"
            value={name}
            maxLength={120}
            autoComplete="off"
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label>
          <span className="i-label">Precio</span>
          {byAmount ? (
            <input className="i-in" disabled value="Al vender" />
          ) : (
            <MoneyInput id="p-price" value={price} onChange={setPrice} />
          )}
        </label>
        <button className="n-button">Agregar</button>
      </div>
      <label className="p-check">
        <input type="checkbox" checked={byAmount} onChange={(e) => setByAmount(e.target.checked)} />
        Se vende por importe
      </label>
      {error && <ErrorText text={error} />}
    </form>
  );
}

export function ProductList({ s }: { s: Start }) {
  if (!s.products.length) return null;
  return (
    <ul className="p-list" aria-label="Catálogo">
      {s.products.map((p) => (
        <li key={p.name}>
          <span>{p.name}</span>
          <span className="n-amount">{p.byAmount ? "Por importe" : money(p.price)}</span>
          <button
            className="n-icon"
            aria-label={`Quitar ${p.name}`}
            onClick={() => s.removeProduct(p.name)}
          >
            <X size={16} strokeWidth={1.6} aria-hidden="true" />
          </button>
        </li>
      ))}
    </ul>
  );
}

export function TablesForm({ s, onDone }: { s: Start; onDone?: () => void }) {
  const [count, setCount] = useState(s.tables || 6);
  const [error, setError] = useState("");
  function save(n: number) {
    const failed = s.saveTables(n);
    setError(failed ?? "");
    if (!failed) onDone?.();
  }
  return (
    <div className="p-stack">
      <div className="p-count" role="group" aria-label="Cantidad de mesas">
        <button
          className="n-button"
          aria-label="Una menos"
          onClick={() => setCount((c) => Math.max(1, c - 1))}
        >
          −
        </button>
        <output className="n-amount">{count}</output>
        <button
          className="n-button"
          aria-label="Una más"
          onClick={() => setCount((c) => Math.min(40, c + 1))}
        >
          +
        </button>
      </div>
      <ul className="p-tables" aria-hidden="true">
        {Array.from({ length: count }, (_, i) => (
          <li key={i}>{String(i + 1).padStart(2, "0")}</li>
        ))}
      </ul>
      <div className="p-actions">
        <button className="n-primary" onClick={() => save(count)}>
          Crear {count} mesas
        </button>
        <button className="n-button" onClick={() => save(0)}>
          No atiendo en mesas
        </button>
      </div>
      {error && <ErrorText text={error} />}
    </div>
  );
}

export function RegisterForm({
  s,
  onDone,
  label = "Abrir caja",
}: {
  s: Start;
  onDone?: () => void;
  label?: string;
}) {
  const [raw, setRaw] = useState("");
  const [error, setError] = useState("");
  function submit(e: FormEvent) {
    e.preventDefault();
    const failed = s.openRegister(Number(raw));
    setError(failed ?? "");
    if (!failed) onDone?.();
  }
  return (
    <form className="p-stack" onSubmit={submit} noValidate>
      <label>
        <span className="i-label">Efectivo con el que empieza</span>
        <MoneyInput id="p-opening" value={raw} onChange={setRaw} />
      </label>
      <div className="h-quick" role="group" aria-label="Montos comunes">
        {[50000, 100000, 200000].map((v) => (
          <button
            key={v}
            type="button"
            className="n-button"
            aria-pressed={raw === String(v)}
            onClick={() => setRaw(String(v))}
          >
            {money(v)}
          </button>
        ))}
      </div>
      <button className="n-primary p-wide">{raw ? label : `${label} sin efectivo`}</button>
      {error && <ErrorText text={error} />}
    </form>
  );
}

// Direct sale over the catalog just created. Charge and receipt are Inicio's.
export function Ticket({
  s,
  title = "Nuevo ticket",
  before,
  startPaying = false,
}: {
  s: Start;
  title?: string;
  before?: () => boolean;
  startPaying?: boolean;
}) {
  const [paying, setPaying] = useState(startPaying);
  const [asking, setAsking] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const lines = grouped(s.draft);
  const total = lines.reduce((sum, [, p]) => sum + p, 0);
  if (s.receipt) return <Receipt salon={s} />;
  if (paying)
    return (
      <Charge
        salon={{
          charge: s.charge,
          chargeDraft: (p) => {
            setPaying(false);
            s.chargeDraft(p);
          },
        }}
        target={{ name: "Venta directa", lines, total }}
        onBack={() => setPaying(false)}
      />
    );
  return (
    <div className="h-detail">
      <header className="n-dialog-head">
        <div>
          <p className="n-eyebrow">Venta directa</p>
          <h2>{title}</h2>
        </div>
      </header>
      {lines.length ? (
        <ul className="n-lines">
          {lines.map(([name, price]) => (
            <li key={name}>
              {name}
              <span className="n-amount">{money(price)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="h-empty">Toca un producto para agregarlo.</p>
      )}
      <div className="h-quick" role="group" aria-label="Agregar producto">
        {s.products.map((p) => (
          <button
            key={p.name}
            className="n-button"
            onClick={() => (p.byAmount ? setAsking(p.name) : s.add(p.name, p.price))}
          >
            + {p.name}
          </button>
        ))}
      </div>
      {asking && (
        <form
          className="p-amount"
          onSubmit={(e) => {
            e.preventDefault();
            if (!amount) return;
            s.add(asking, Number(amount));
            setAsking(null);
            setAmount("");
          }}
        >
          <label htmlFor="p-by-amount" className="i-label">
            Importe de {asking}
          </label>
          <MoneyInput id="p-by-amount" value={amount} onChange={setAmount} />
          <button className="n-button">Agregar</button>
        </form>
      )}
      <p className="n-total">
        Total <span className="n-amount">{money(total)}</span>
      </p>
      <div className="h-detail-actions">
        {!!total && (
          <button className="n-button" onClick={s.discard}>
            Descartar
          </button>
        )}
        <button
          className="n-primary"
          disabled={!total}
          onClick={() => (!before || before()) && setPaying(true)}
        >
          Cobrar {money(total)}
        </button>
      </div>
    </div>
  );
}

// What can wait until after the first sale.
export function Later({ s }: { s: Start }) {
  const rows = [
    ...(s.tables === null ? [["Mesas", "Para abrir cuentas por mesa."]] : []),
    ["Equipo", "Invita a quien trabaja contigo."],
    ["Cobros", "Activa Nequi, Bre-B o tarjeta."],
    ["Módulos", "Inventario, Gastos y Notas están apagados."],
  ];
  return (
    <section className="n-section" aria-labelledby="p-later">
      <header className="n-section-head">
        <h2 id="p-later">Cuando quieras</h2>
        <p className="n-count">En Configuración</p>
      </header>
      <ul className="p-later">
        {rows.map(([name, text]) => (
          <li key={name}>
            <strong>{name}</strong>
            <span>{text}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

// Inicio once the first sale is done: what day-to-day looks like from here.
export function Running({ s, onSell }: { s: Start; onSell: () => void }) {
  const total = s.sales.reduce((sum, t) => sum + t.total, 0);
  return (
    <>
      {!!s.tables && (
        <section className="n-section">
          <header className="n-section-head">
            <h2>Mesas</h2>
          </header>
          <ul className="p-tables">
            {Array.from({ length: s.tables }, (_, i) => (
              <li key={i}>{String(i + 1).padStart(2, "0")}</li>
            ))}
          </ul>
        </section>
      )}
      <section className="n-section">
        <header className="n-section-head">
          <h2>Ventas directas</h2>
          <p className="n-count">
            {s.sales.length} · <span className="n-amount">{money(total)}</span>
          </p>
          <button className="n-primary" onClick={onSell}>
            Venta directa
          </button>
        </header>
        <ul className="n-lines">
          {s.sales.map((t) => (
            <li key={t.code}>
              {t.lines.map(([n]) => n).join(", ")} · {t.method}
              <span className="n-amount">{money(t.total)}</span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
