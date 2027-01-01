import { useState, type FormEvent, type ReactNode } from "react";
import { Plus, X } from "lucide-react";
import { money } from "../marco/demo";
import { Charge, Receipt } from "../inicio/cobro";
import { Glyph } from "../inicio/table-views";
import { grouped, type Start } from "./data";

// Only Inicio's vocabulary here: h-detail card, n-dialog-head, i-field, h-detail-actions.
export const digits = (value: string) => value.replace(/\D/g, "").replace(/^0+/, "").slice(0, 7);

// The right column card, as Inicio draws an open account.
export function Card({
  eyebrow,
  title,
  children,
}: {
  eyebrow: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="h-detail">
      <header className="n-dialog-head">
        <div>
          <p className="n-eyebrow">{eyebrow}</p>
          <h2>{title}</h2>
        </div>
      </header>
      {children}
    </div>
  );
}

export function MoneyInput({
  id,
  value,
  onChange,
  placeholder = "$ 0",
  label,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  label?: string;
}) {
  return (
    <input
      id={id}
      aria-label={label}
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
    <p className="n-help" data-error role="alert">
      {text}
    </p>
  );
}

// Name + price, Enter adds and keeps typing.
export function AddProduct({ s }: { s: Start }) {
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [byAmount, setByAmount] = useState(false);
  const [error, setError] = useState("");
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const failed = s.addProduct(name, byAmount ? 0 : Number(price), byAmount);
    setError(failed ?? "");
    if (failed) return;
    setName("");
    setPrice("");
    setByAmount(false);
    e.currentTarget.querySelector("input")?.focus();
  }
  return (
    <form onSubmit={submit} noValidate>
      <div className="i-grid2">
        <label className="i-field">
          <span className="i-label">Producto</span>
          <input
            className="i-in"
            value={name}
            maxLength={120}
            autoComplete="off"
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label className="i-field">
          <span className="i-label">Precio</span>
          {byAmount ? (
            <input className="i-in" disabled value="Al vender" />
          ) : (
            <MoneyInput id="p-price" value={price} onChange={setPrice} />
          )}
        </label>
      </div>
      <label className="q-check">
        <input type="checkbox" checked={byAmount} onChange={(e) => setByAmount(e.target.checked)} />
        Se vende por importe
      </label>
      {error && <ErrorText text={error} />}
      <div className="h-detail-actions">
        <button className="n-button">Agregar</button>
      </div>
    </form>
  );
}

export function ProductList({ s }: { s: Start }) {
  if (!s.products.length) return null;
  return (
    <ul className="n-lines q-catalog" aria-label="Catálogo">
      {s.products.map((p) => (
        <li key={p.name}>
          {p.name}
          <span>
            <span className="n-amount">{p.byAmount ? "Por importe" : money(p.price)}</span>
            <button
              className="n-icon"
              aria-label={`Quitar ${p.name}`}
              onClick={() => s.removeProduct(p.name)}
            >
              <X size={16} strokeWidth={1.6} aria-hidden="true" />
            </button>
          </span>
        </li>
      ))}
    </ul>
  );
}

export function TablesForm({ s, onDone }: { s: Start; onDone: () => void }) {
  const [count, setCount] = useState(s.tables || 6);
  const [error, setError] = useState("");
  function save(n: number) {
    const failed = s.saveTables(n);
    setError(failed ?? "");
    if (!failed) onDone();
  }
  return (
    <>
      <label className="i-field">
        <span className="i-label">Cuántas mesas</span>
        <input
          className="i-in"
          type="number"
          min={1}
          max={40}
          value={count}
          onChange={(e) => setCount(Math.min(40, Math.max(1, +e.target.value)))}
        />
      </label>
      <p className="n-help">El lugar de cada una se acomoda después en Configuración.</p>
      {error && <ErrorText text={error} />}
      <div className="h-detail-actions">
        <button className="n-button" onClick={() => save(0)}>
          No atiendo en mesas
        </button>
        <button className="n-primary" onClick={() => save(count)}>
          Crear {count} mesas
        </button>
      </div>
    </>
  );
}

export function RegisterForm({ s, onDone }: { s: Start; onDone: () => void }) {
  const [raw, setRaw] = useState("");
  const [error, setError] = useState("");
  function submit(e: FormEvent) {
    e.preventDefault();
    const failed = s.openRegister(Number(raw));
    setError(failed ?? "");
    if (!failed) onDone();
  }
  return (
    <form onSubmit={submit} noValidate>
      <label className="i-field">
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
      {error && <ErrorText text={error} />}
      <div className="h-detail-actions">
        <button className="n-primary">{raw ? "Abrir caja" : "Abrir caja sin efectivo"}</button>
      </div>
    </form>
  );
}

// Direct sale over the catalog just created. Charge and receipt are Inicio's.
export function Ticket({ s }: { s: Start }) {
  const [paying, setPaying] = useState(false);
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
    <Card eyebrow="Venta directa · se cobra al momento" title="Nuevo ticket">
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
        <p className="h-empty">Toca los productos para armar el ticket.</p>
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
          onSubmit={(e) => {
            e.preventDefault();
            if (!amount) return;
            s.add(asking, Number(amount));
            setAsking(null);
            setAmount("");
          }}
        >
          <label className="i-field q-gap">
            <span className="i-label">Importe de {asking}</span>
            <MoneyInput id="p-by-amount" value={amount} onChange={setAmount} />
          </label>
          <div className="h-detail-actions">
            <button className="n-button">Agregar</button>
          </div>
        </form>
      )}
      <p className="n-total">
        Total <span className="n-amount">{money(total)}</span>
      </p>
      <div className="h-detail-actions">
        <button className="n-primary" disabled={!total} onClick={() => setPaying(true)}>
          Cobrar {money(total)}
        </button>
      </div>
    </Card>
  );
}

// What can wait until after the first sale.
export function Later({ s }: { s: Start }) {
  const rows = [
    ["Equipo", "Invita a quien trabaja contigo"],
    ["Cobros", "Activa Nequi, Bre-B o tarjeta"],
    ["Módulos", "Inventario, Gastos y Notas están apagados"],
    ...(s.tables === 0 ? [["Mesas", "Para abrir cuentas por mesa"]] : []),
  ];
  return (
    <section className="n-section" aria-labelledby="q-later">
      <header className="n-section-head">
        <h2 id="q-later">Cuando quieras</h2>
        <p className="n-count">En Configuración</p>
      </header>
      <ul className="h-sold q-later">
        {rows.map(([name, text]) => (
          <li key={name}>
            <span className="h-when">{name}</span>
            <span>{text}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

// The floor with Inicio's own table drawing.
export function Floor({ count }: { count: number }) {
  return (
    <div className="p-floor" style={{ gridTemplateColumns: "1fr" }}>
      <section className="p-area" data-i="0" aria-label="Salón">
        <p className="p-area-name">Salón</p>
        <ul style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}>
          {Array.from({ length: count }, (_, i) => (
            <li key={i}>
              <div className="t-sil" data-state="free">
                <span className="t-sil-art">
                  <Glyph kind="cuadrada" />
                  <b>{String(i + 1).padStart(2, "0")}</b>
                </span>
                <small className="t-free">Libre</small>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export function Sold({ s }: { s: Start }) {
  const total = s.sales.reduce((sum, t) => sum + t.total, 0);
  return (
    <section className="n-section" aria-labelledby="q-sold">
      <header className="n-section-head">
        <h2 id="q-sold">Ventas directas</h2>
        <p className="n-count">
          {s.sales.length} tickets · <span className="n-amount">{money(total)}</span>
        </p>
      </header>
      <ul className="h-sold">
        {s.sales.map((t) => (
          <li key={t.code}>
            <span className="h-when">11:05</span>
            <span>
              {t.lines.map(([n]) => n).join(", ")}
              <small>
                {t.code} · {t.method}
              </small>
            </span>
            <span className="n-amount">{money(t.total)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function SellButton({ disabled, onClick }: { disabled?: boolean; onClick: () => void }) {
  return (
    <button className="n-primary h-new" disabled={disabled} onClick={onClick}>
      <Plus size={16} strokeWidth={1.8} aria-hidden="true" /> Venta directa
    </button>
  );
}
