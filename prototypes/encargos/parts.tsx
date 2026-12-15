import { useState, type ReactNode } from "react";
import { Minus, Plus } from "lucide-react";
import { money } from "../marco/demo";
import { methods, type Method } from "../inicio/salon";

// Shared by the three variants: data, draft state and fields. Variants only decide the order and shape.
export const TODAY = "2026-12-10";
export const NOW = "11:05"; // ponytail: fixed clock, same morning shift as inicio.

export const catalog: [string, number, string][] = [
  ["Torta de zanahoria", 45000, "Tortas"],
  ["Torta de chocolate", 48000, "Tortas"],
  ["Torta de limón", 42000, "Tortas"],
  ["Torta de naranja", 40000, "Tortas"],
  ["Cheesecake", 52000, "Tortas"],
  ["Torta de cumpleaños (20 porciones)", 180000, "Tortas"],
  ["Pandebono", 2000, "Panadería"],
  ["Pan de queso", 2500, "Panadería"],
  ["Almojábana", 2500, "Panadería"],
  ["Buñuelo", 1800, "Panadería"],
  ["Croissant", 12400, "Panadería"],
  ["Pan de chocolate", 9000, "Panadería"],
  ["Pan integral", 8000, "Panadería"],
  ["Brownie", 6500, "Postres"],
  ["Galleta de avena", 3500, "Postres"],
  ["Galleta de chocolate", 3800, "Postres"],
  ["Alfajor", 4500, "Postres"],
  ["Cupcake", 6000, "Postres"],
  ["Tres leches", 9500, "Postres"],
  ["Flan", 7000, "Postres"],
  ["Americano", 7000, "Bebidas"],
  ["Latte", 10000, "Bebidas"],
  ["Capuchino", 9500, "Bebidas"],
  ["Chocolate caliente", 9500, "Bebidas"],
  ["Cold brew", 11000, "Bebidas"],
  ["Jugo natural", 8000, "Bebidas"],
  ["Limonada", 7500, "Bebidas"],
  ["Termo de café", 25000, "Bebidas"],
  ["Empanada", 3500, "Salados"],
  ["Pastel de pollo", 5500, "Salados"],
  ["Quiche", 11000, "Salados"],
  ["Sándwich de pollo", 16000, "Salados"],
  ["Tostada de aguacate", 14750, "Salados"],
  ["Bandeja de pasabocas", 60000, "Salados"],
];

export type Encargo = {
  code: string;
  who: string;
  phone: string;
  what: string;
  date: string;
  time: string;
  total: number;
  paid: number;
  note: string;
};
export const seed: Encargo[] = [
  [
    "E-017",
    "Café Lupe",
    "2 × Cheesecake",
    "2026-12-10",
    "15:30",
    104000,
    104000,
    "",
    "Recoge en el mostrador",
  ],
  [
    "E-018",
    "Laura Ríos",
    "3 × Torta de zanahoria",
    "2026-12-12",
    "10:00",
    135000,
    40000,
    "300 123 4567",
    "Texto en la tarjeta: Feliz cumpleaños",
  ],
  [
    "E-019",
    "Oficina Calle 10",
    "50 × Pandebono, 2 × Termo de café",
    "2026-12-14",
    "07:00",
    150000,
    0,
    "",
    "Dejar en recepción",
  ],
  [
    "E-020",
    "Martín Díaz",
    "1 × Torta de cumpleaños (20 porciones)",
    "2026-12-18",
    "16:00",
    180000,
    90000,
    "311 765 4321",
    "",
  ],
].map(([code, who, what, date, time, total, paid, phone, note]) => ({
  code,
  who,
  what,
  date,
  time,
  total,
  paid,
  phone,
  note,
})) as Encargo[];

// «50 × Pandebono, 2 × Termo» → lines with their subtotal at catalog price.
export function linesOf({ what }: Pick<Encargo, "what">) {
  return what.split(", ").flatMap((part) => {
    const [, qty, name] = part.match(/^(\d+) × (.+)$/) ?? [];
    if (!name) return [];
    const price = catalog.find(([n]) => n === name)?.[1] ?? 0;
    return [{ qty: Number(qty), name, amount: Number(qty) * price }];
  });
}

// Dates
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const fmt = (iso: string, o: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("es-CO", { ...o, timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
export const dayLong = (iso: string) => cap(fmt(iso, { weekday: "long", day: "numeric" }));
export const dayShort = (iso: string) => fmt(iso, { weekday: "short" });
export const dayNum = (iso: string) => fmt(iso, { day: "numeric" });
export const isoDay = (n: number) => `2026-12-${String(n).padStart(2, "0")}`;
export const when = (iso: string, time: string) => `${dayLong(iso)} · ${time.replace(/^0/, "")}`;
export const stamp = (e: Pick<Encargo, "date" | "time">) => `${e.date}T${e.time}`;
export const slotLabel = (time: string) => time.replace(/^0/, "");

// Draft
type Draft = {
  who: string;
  phone: string;
  date: string;
  time: string;
  qty: Record<string, number>;
  advance: string;
  method: Method;
  note: string;
};
const empty: Draft = {
  who: "",
  phone: "",
  date: "",
  time: "",
  qty: {},
  advance: "",
  method: "Efectivo",
  note: "",
};

export function useDraft() {
  const [d, set] = useState<Draft>(empty);
  const patch = (p: Partial<Draft>) => set((s) => ({ ...s, ...p }));
  const setQty = (name: string, n: number) =>
    set((s) => ({ ...s, qty: { ...s.qty, [name]: Math.max(0, Math.min(999, n || 0)) } }));
  const lines = catalog
    .filter(([name]) => d.qty[name] > 0)
    .map(([name, price]) => ({ name, qty: d.qty[name], price, amount: d.qty[name] * price }));
  const total = lines.reduce((sum, l) => sum + l.amount, 0);
  const advance = Number(d.advance) || 0;
  const past = d.date === TODAY && !!d.time && d.time <= NOW;
  const missing = [
    !d.who.trim() && "cliente",
    !lines.length && "productos",
    (!d.date || !d.time) && "fecha y hora",
    past && "una hora que no haya pasado",
    advance > total && "un anticipo que no supere el total",
  ].filter(Boolean) as string[];
  const build = (): Omit<Encargo, "code"> => ({
    who: d.who.trim(),
    phone: d.phone.trim(),
    what: lines.map((l) => `${l.qty} × ${l.name}`).join(", "),
    date: d.date,
    time: d.time,
    total,
    paid: advance,
    note: d.note.trim(),
  });
  return { d, patch, setQty, lines, total, advance, missing, build };
}
export type DraftApi = ReturnType<typeof useDraft>;
export type CreateProps = {
  onSave: (e: Omit<Encargo, "code">) => void;
  onCancel: () => void;
};

// Fields
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="e-field">
      <span className="e-label">{label}</span>
      {children}
    </label>
  );
}

export function Client({ draft: { d, patch } }: { draft: DraftApi }) {
  return (
    <div className="e-grid2">
      <Field label="Nombre">
        <input
          className="e-in"
          autoComplete="off"
          value={d.who}
          onChange={(e) => patch({ who: e.target.value })}
          placeholder="Laura Ríos"
        />
      </Field>
      <Field label="Teléfono (opcional)">
        <input
          className="e-in"
          type="tel"
          inputMode="tel"
          value={d.phone}
          onChange={(e) => patch({ phone: e.target.value })}
          placeholder="300 123 4567"
        />
      </Field>
    </div>
  );
}

const shortcuts: [string, string][] = [
  ["Mañana", "2026-12-11"],
  ["Sábado", "2026-12-12"],
  ["Lunes", "2026-12-14"],
];
export function When({ draft: { d, patch } }: { draft: DraftApi }) {
  return (
    <>
      <div className="n-filter e-chips" role="group" aria-label="Atajos de fecha">
        {shortcuts.map(([label, iso]) => (
          <button
            key={iso}
            type="button"
            aria-pressed={d.date === iso}
            onClick={() => patch({ date: iso })}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="e-grid2">
        <Field label="Fecha">
          <input
            className="e-in"
            type="date"
            min={TODAY}
            value={d.date}
            onChange={(e) => patch({ date: e.target.value })}
          />
        </Field>
        <Field label="Hora de entrega">
          <input
            className="e-in"
            type="time"
            step={900}
            value={d.time}
            onChange={(e) => patch({ time: e.target.value })}
          />
        </Field>
      </div>
    </>
  );
}

export function Stepper({
  name,
  qty,
  set,
}: {
  name: string;
  qty: number;
  set: (n: number) => void;
}) {
  return (
    <div className="e-step" role="group" aria-label={name}>
      <button
        type="button"
        aria-label={`Quitar uno de ${name}`}
        disabled={!qty}
        onClick={() => set(qty - 1)}
      >
        <Minus size={14} strokeWidth={1.8} aria-hidden="true" />
      </button>
      <input
        inputMode="numeric"
        aria-label={`Cantidad de ${name}`}
        placeholder="0"
        value={qty || ""}
        onChange={(e) => set(parseInt(e.target.value.replace(/\D/g, ""), 10))}
      />
      <button type="button" aria-label={`Agregar uno de ${name}`} onClick={() => set(qty + 1)}>
        <Plus size={14} strokeWidth={1.8} aria-hidden="true" />
      </button>
    </div>
  );
}

// Every product as a row with its quantity: the order sheet.
export function Products({ draft: { d, setQty, total } }: { draft: DraftApi }) {
  return (
    <>
      <ul className="e-prods">
        {catalog.map(([name, price]) => (
          <li key={name}>
            <p>
              {name}
              <small>{money(price)}</small>
            </p>
            <Stepper name={name} qty={d.qty[name] ?? 0} set={(n) => setQty(name, n)} />
            <span className="n-amount e-sub">
              {d.qty[name] > 0 ? money(d.qty[name] * price) : ""}
            </span>
          </li>
        ))}
      </ul>
      <p className="n-total">
        Total <span className="n-amount">{money(total)}</span>
      </p>
    </>
  );
}

export function Note({ draft: { d, patch } }: { draft: DraftApi }) {
  return (
    <Field label="Nota (opcional)">
      <textarea
        className="e-in"
        rows={2}
        value={d.note}
        onChange={(e) => patch({ note: e.target.value })}
        placeholder="Detalles para preparar o entregar"
      />
    </Field>
  );
}

export function Advance({ draft: { d, patch, total, advance } }: { draft: DraftApi }) {
  const over = advance > total;
  return (
    <>
      <div className="e-adv">
        <Field label="Monto (opcional)">
          <input
            className="e-in"
            inputMode="numeric"
            placeholder="0"
            aria-invalid={over}
            aria-describedby="e-adv-help"
            value={d.advance}
            onChange={(e) => patch({ advance: e.target.value.replace(/\D/g, "").slice(0, 7) })}
          />
        </Field>
        <Field label="Medio">
          <select
            className="e-in"
            value={d.method}
            onChange={(e) => patch({ method: e.target.value as Method })}
          >
            {methods.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </Field>
        <button
          type="button"
          className="n-button"
          disabled={!total}
          onClick={() => patch({ advance: String(Math.round(total / 2)) })}
        >
          Mitad
        </button>
      </div>
      <p id="e-adv-help" className="n-help" data-error={over || undefined}>
        {over
          ? `El anticipo no puede superar el total (${money(total)}).`
          : total
            ? `Saldo al entregar: ${money(total - advance)}.`
            : "Agrega productos para calcular el saldo."}
      </p>
    </>
  );
}

export function SaveBar({ draft, onSave, onCancel }: { draft: DraftApi } & CreateProps) {
  const { missing, total, build } = draft;
  return (
    <div className="e-bar">
      <p id="e-missing" className="n-help">
        {missing.length ? `Falta: ${missing.join(", ")}.` : "Todo listo para guardar."}
      </p>
      <div className="e-bar-actions">
        <button type="button" className="n-button" onClick={onCancel}>
          Cancelar
        </button>
        <button
          type="button"
          className="n-primary"
          disabled={!!missing.length}
          aria-describedby="e-missing"
          onClick={() => onSave(build())}
        >
          Guardar encargo{total ? ` · ${money(total)}` : ""}
        </button>
      </div>
    </div>
  );
}
