import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from "react";
import { money } from "../marco/demo";
import { Glyph } from "../inicio/table-views";
import { kinds } from "../inicio/seating";
import type { Kind } from "../inicio/seating";
import { flowOf, flows, type Rules } from "../mesas/flows";
import {
  FLOOR_COLS,
  FLOOR_FIT,
  FLOOR_MAX_ROWS,
  type Biz,
  type BizState,
  type CatalogState,
  type Pos,
  type Product,
  type SalonConfig,
} from "./config";

// Shared: a Toast-less notice line is handled by the dialog; these are only the section bodies.
function Head({ title, lede }: { title: string; lede: string }) {
  return (
    <header className="n-head">
      <h1>{title}</h1>
      <p className="n-lede">{lede}</p>
    </header>
  );
}

function Group({ title, children, help }: { title: string; children: ReactNode; help?: string }) {
  return (
    <section className="n-section e-group">
      <header className="n-section-head">
        <h2>{title}</h2>
      </header>
      {help && <p className="n-help">{help}</p>}
      {children}
    </section>
  );
}

function Field({ label, children, error }: { label: string; children: ReactNode; error?: string }) {
  return (
    <label className="i-field">
      <span className="i-label">
        {label}
        {error && <span data-error>{error}</span>}
      </span>
      {children}
    </label>
  );
}

// Sticky bar: only when something changed. Saving needs connection (production: RPC).
function SaveBar({ biz, online }: { biz: BizState; online: boolean }) {
  if (!biz.dirty) return null;
  return (
    <div className="e-savebar" role="region" aria-label="Cambios sin guardar">
      <span className="n-state" data-tone="warn">
        {online ? "Cambios sin guardar" : "Sin conexión: guardar necesita conexión"}
      </span>
      <button className="n-button" onClick={biz.discard}>
        Descartar
      </button>
      <button className="n-primary" disabled={!online} onClick={biz.save}>
        Guardar cambios
      </button>
    </div>
  );
}

const moduleList = [
  [
    "pedidos",
    "Ventas y caja",
    "Cuentas, cobros, caja y recibos internos. (Llave «Pedidos» en el sistema.)",
  ],
  ["mesas", "Plano de mesas", "Requiere Ventas y caja."],
  ["inventario", "Inventario", "Independiente de Ventas."],
  ["gastos", "Gastos", "Registro de gastos del negocio."],
  ["notas", "Notas", "Apuntes y recetas escritas."],
] as const;

export function General({ biz, online }: { biz: BizState; online: boolean }) {
  const d = biz.draft;
  return (
    <div className="n-page">
      <Head title="General" lede="Identidad del negocio, módulos activos y límites sin conexión." />
      <Group title="Identidad">
        <div className="e-form">
          <Field label="Nombre" error={d.name.trim() ? undefined : "Escribe un nombre."}>
            <input
              className="i-in"
              value={d.name}
              onChange={(e) => biz.set({ name: e.target.value })}
            />
          </Field>
          <Field label="Moneda de operación">
            <select
              className="i-in"
              value={d.currency}
              onChange={(e) => biz.set({ currency: e.target.value })}
            >
              {["COP", "MXN", "USD", "EUR"].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Field>
          <Field label="Formato regional">
            <select
              className="i-in"
              value={d.locale}
              onChange={(e) => biz.set({ locale: e.target.value })}
            >
              <option value="es-CO">Español · Colombia</option>
              <option value="es-MX">Español · México</option>
              <option value="es-ES">Español · España</option>
              <option value="en-US">English · United States</option>
            </select>
          </Field>
          <Field label="Zona horaria">
            <select
              className="i-in"
              value={d.timeZone}
              onChange={(e) => biz.set({ timeZone: e.target.value })}
            >
              {["America/Bogota", "America/Mexico_City", "America/New_York", "Europe/Madrid"].map(
                (z) => (
                  <option key={z}>{z}</option>
                ),
              )}
            </select>
          </Field>
          <Field label="Inicio del día operativo">
            <input
              className="i-in"
              type="time"
              value={d.dayStart}
              onChange={(e) => biz.set({ dayStart: e.target.value })}
            />
          </Field>
        </div>
      </Group>
      <Group title="Módulos" help="Desactivar un módulo lo oculta; su historial se conserva.">
        <ul className="e-list">
          {moduleList.map(([id, name, detail]) => {
            const blocked = id === "mesas" && !d.modules.pedidos;
            return (
              <li key={id}>
                <label className="e-row e-switch">
                  <span>
                    <strong>{name}</strong>
                    <small>{blocked ? "Activa Ventas y caja primero." : detail}</small>
                  </span>
                  <input
                    type="checkbox"
                    role="switch"
                    checked={d.modules[id]}
                    disabled={blocked}
                    onChange={(e) => biz.setModule(id, e.target.checked)}
                  />
                </label>
              </li>
            );
          })}
        </ul>
      </Group>
      <Group
        title="Sin conexión"
        help="Cuánto se puede trabajar sin conexión antes de pedir sincronizar."
      >
        <div className="e-form e-two">
          <Field label="Margen (horas)">
            <input
              className="i-in"
              type="number"
              min={1}
              value={d.offlineMargin}
              onChange={(e) => biz.set({ offlineMargin: +e.target.value })}
            />
          </Field>
          <Field
            label="Límite (horas)"
            error={d.offlineLimit < d.offlineMargin ? "Debe ser mayor que el margen." : undefined}
          >
            <input
              className="i-in"
              type="number"
              min={1}
              value={d.offlineLimit}
              onChange={(e) => biz.set({ offlineLimit: +e.target.value })}
            />
          </Field>
        </div>
      </Group>
      <SaveBar biz={biz} online={online} />
    </div>
  );
}

const methodList = [
  ["nequi", "Nequi", "Número de Nequi", "Se muestra al cobrar para que el cliente transfiera."],
  ["bre-b", "Bre-B", "Llave Bre-B", "Se muestra al cobrar; la verificación es manual."],
  ["tarjeta", "Tarjeta", "Datáfono (opcional)", "Se confirma con el comprobante del datáfono."],
] as const;

function FlowPicker({
  name,
  label,
  rules,
  onPick,
}: {
  name: string;
  label: string;
  rules: Rules;
  onPick: (rules: Rules) => void;
}) {
  const current = flowOf(rules);
  return (
    <fieldset className="e-flows">
      <legend className="i-label">{label}</legend>
      <ul className="e-list">
        {flows.map((f) => (
          <li key={f.id}>
            <label className="e-row e-switch">
              <span>
                <strong>{f.name}</strong>
                <small>{f.steps}</small>
              </span>
              <input
                type="radio"
                name={name}
                checked={current === f}
                onChange={() => onPick({ timing: f.timing, tracking: f.tracking })}
              />
            </label>
          </li>
        ))}
      </ul>
    </fieldset>
  );
}

export function Cobros({ biz, online }: { biz: BizState; online: boolean }) {
  const d = biz.draft;
  const sel = <K extends keyof Biz>(key: K, options: readonly (readonly [string, string])[]) => (
    <select
      className="i-in"
      value={String(d[key])}
      onChange={(e) => biz.set({ [key]: e.target.value } as Partial<Biz>)}
    >
      {options.map(([v, l]) => (
        <option key={v} value={v}>
          {l}
        </option>
      ))}
    </select>
  );
  return (
    <div className="n-page">
      <Head
        title="Cobros"
        lede="Con qué se puede pagar y cómo se cobra, se devuelve y se entrega."
      />
      <Group
        title="Medios de pago"
        help="Solo el efectivo cuenta para la caja; los demás se informan por medio en el cierre."
      >
        <ul className="e-list">
          <li className="e-row e-switch">
            <span>
              <strong>Efectivo</strong>
              <small>Siempre activo. Entra a la caja del turno.</small>
            </span>
            <input type="checkbox" role="switch" checked disabled aria-label="Efectivo" />
          </li>
          {methodList.map(([id, name, refLabel, detail]) => {
            const m = d.methods[id];
            const set = (patch: Partial<typeof m>) =>
              biz.set({ methods: { ...d.methods, [id]: { ...m, ...patch } } });
            return (
              <li key={id}>
                <label className="e-row e-switch">
                  <span>
                    <strong>{name}</strong>
                    <small>{detail}</small>
                  </span>
                  <input
                    type="checkbox"
                    role="switch"
                    checked={m.on}
                    onChange={(e) => set({ on: e.target.checked })}
                  />
                </label>
                {m.on && (
                  <div className="e-ref">
                    <Field label={refLabel}>
                      <input
                        className="i-in"
                        value={m.ref}
                        onChange={(e) => set({ ref: e.target.value })}
                      />
                    </Field>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </Group>
      <Group
        title="Flujo de los pedidos"
        help="Define los pasos y los botones que ve el equipo. Las cuentas ya abiertas siguen con el flujo con el que empezaron."
      >
        <FlowPicker
          name="flow-counter"
          label="En el local"
          rules={{ timing: d.counterTiming, tracking: d.counterTracking }}
          onPick={(r) => biz.set({ counterTiming: r.timing, counterTracking: r.tracking })}
        />
        <FlowPicker
          name="flow-takeout"
          label="Para llevar"
          rules={{ timing: d.takeoutTiming, tracking: d.takeoutTracking }}
          onPick={(r) => biz.set({ takeoutTiming: r.timing, takeoutTracking: r.tracking })}
        />
      </Group>
      <Group title="Reglas de cobro">
        <div className="e-form">
          <Field label="Forma de registrar el efectivo">
            {sel("cashEntry", [
              ["exact", "Cobro rápido con efectivo exacto"],
              ["received", "Capturar efectivo recibido y calcular cambio"],
            ])}
          </Field>
          <Field label="Reembolsos">
            {sel("refund", [
              ["disabled", "Deshabilitados"],
              ["total_only", "Devolución total"],
              ["total_and_items", "Total, productos y cantidades"],
            ])}
          </Field>
        </div>
      </Group>
      <SaveBar biz={biz} online={online} />
    </div>
  );
}

// ---- Catálogo ----
function ProductEditor({
  cat,
  product,
  onDone,
}: {
  cat: CatalogState;
  product: Product | null;
  onDone: () => void;
}) {
  const [name, setName] = useState(product?.name ?? "");
  const [price, setPrice] = useState(String(product?.price ?? ""));
  const [mode, setMode] = useState<Product["mode"]>(product?.mode ?? "quantity");
  const [active, setActive] = useState(product?.active ?? true);
  const [error, setError] = useState<string>();
  return (
    <form
      className="i-form"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const failed = cat.save(product?.id ?? null, {
          name,
          price: mode === "amount" ? 0 : Math.round(+price || 0),
          mode,
          active,
        });
        setError(failed ?? undefined);
        if (!failed) onDone();
      }}
    >
      <header className="e-pane-head">
        <div>
          <h2>{product ? product.name : "Nuevo producto"}</h2>
          <p>{product ? "Editar producto" : "Se vende desde Mesas y desde ventas directas."}</p>
        </div>
      </header>
      <Field label="Nombre" error={error?.includes("nombre") ? error : undefined}>
        <input
          className="i-in"
          value={name}
          maxLength={80}
          onChange={(e) => setName(e.target.value)}
        />
      </Field>
      <Field label="Modo de venta">
        <select
          className="i-in"
          value={mode}
          onChange={(e) => setMode(e.target.value as Product["mode"])}
        >
          <option value="quantity">Por cantidad</option>
          <option value="amount">Por importe (se escribe al vender)</option>
        </select>
      </Field>
      {mode === "quantity" && (
        <Field label="Precio" error={error?.includes("precio") ? error : undefined}>
          <input
            className="i-in"
            inputMode="numeric"
            placeholder="9500"
            value={price}
            onChange={(e) => setPrice(e.target.value.replace(/\D/g, ""))}
          />
        </Field>
      )}
      <label className="e-row e-switch">
        <span>
          <strong>Disponible para vender</strong>
          <small>Un producto inactivo se oculta; sus ventas pasadas se conservan.</small>
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={active}
          onChange={(e) => setActive(e.target.checked)}
        />
      </label>
      <div className="e-editor-actions">
        <button className="n-primary" disabled={!name.trim()}>
          {product ? "Guardar cambios" : "Crear producto"}
        </button>
        {product && (
          <button type="button" className="n-button" onClick={onDone}>
            Cerrar
          </button>
        )}
      </div>
    </form>
  );
}

export function Catalogo({ cat }: { cat: CatalogState }) {
  const [sel, setSel] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [round, setRound] = useState(0);
  const product = cat.list.find((p) => p.id === sel) ?? null;
  const shown = cat.list.filter((p) => p.name.toLowerCase().includes(q.trim().toLowerCase()));
  const section = (active: boolean) => shown.filter((p) => p.active === active);
  return (
    <div className="n-page">
      <Head title="Catálogo" lede="Productos, precios y modo de venta." />
      <div className="e-split">
        <section aria-label="Productos">
          <header className="n-section-head">
            <input
              className="i-in e-search"
              type="search"
              aria-label="Buscar producto"
              placeholder="Buscar"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            <button className="n-button e-new" aria-pressed={!product} onClick={() => setSel(null)}>
              Nuevo
            </button>
          </header>
          {([true, false] as const).map((active) =>
            section(active).length === 0 ? null : (
              <div key={String(active)} className="e-cat-group">
                <h3 className="e-sub">
                  {active ? "Disponibles" : "Inactivos"} · {section(active).length}
                </h3>
                <ul className="e-list">
                  {section(active).map((p) => (
                    <li key={p.id}>
                      <button
                        className="e-row e-person e-compact e-prod"
                        aria-current={sel === p.id}
                        onClick={() => setSel(p.id)}
                      >
                        <span className="e-who">
                          <strong>{p.name}</strong>
                          <small>{p.mode === "amount" ? "Por importe" : "Por cantidad"}</small>
                        </span>
                        <span className="e-sum">{p.mode === "amount" ? "—" : money(p.price)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ),
          )}
          {shown.length === 0 && <p className="i-empty">Ningún producto coincide.</p>}
        </section>
        <aside className="e-pane">
          <ProductEditor
            key={`${sel ?? "new"}-${round}`}
            cat={cat}
            product={product}
            onDone={() => {
              setSel(null);
              setRound((n) => n + 1);
            }}
          />
        </aside>
      </div>
    </div>
  );
}

// ---- Mesas: areas, grid cells, table type ----
// The bar says what is selected and how to finish; the tools for it sit on top, next to Deshacer.
// Same three zones in every state, so it never changes height: [who: name over meta] [hint or error] [remove | Listo].
function BarRows({
  who,
  meta,
  remove,
  onDone,
  hint,
  error,
}: {
  who: ReactNode;
  meta: string;
  remove?: ReactNode;
  onDone?: () => void;
  hint: string;
  error?: string;
}) {
  return (
    <>
      <div className="e-who">
        {who}
        <span className="e-meta">{meta}</span>
      </div>
      <p className="e-hint" data-error={error ? "" : undefined} role={error ? "alert" : undefined}>
        {error ?? hint}
      </p>
      {onDone && (
        <div className="e-exit">
          {remove}
          <span className="e-exit-rule" aria-hidden="true" />
          <button className="n-button e-done" onClick={onDone}>
            Listo
          </button>
        </div>
      )}
    </>
  );
}

// Table in the bar: its name is the title (editable in place); its type is picked on top.
function TableQuick({
  salon,
  name,
  kind,
  area,
  onGone,
  onRename,
  onDone,
}: {
  salon: SalonConfig;
  name: string;
  kind: Kind;
  area: string;
  onGone: () => void;
  onRename: (n: string) => void;
  onDone: () => void;
}) {
  const [draft, setDraft] = useState(name);
  const [error, setError] = useState<string>();
  function commit(next: { name: string; kind: Kind }) {
    const failed = salon.editTable(name, next);
    setError(failed ?? undefined);
    if (!failed) onRename(next.name.trim());
  }
  return (
    <BarRows
      who={
        <input
          className="e-who-name"
          aria-label="Nombre de la mesa"
          aria-invalid={!!error}
          value={draft}
          disabled={!salon.online}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => draft !== name && commit({ name: draft, kind })}
          onKeyDown={(e) => e.key === "Enter" && commit({ name: draft, kind })}
        />
      }
      meta={`${area} · ${kinds[kind].seats} sillas`}
      error={error}
      hint={
        salon.online
          ? `${kinds[kind].label}. Arrástrala para cambiarla de casilla.`
          : "Sin conexión: puedes ver el plano; cambiarlo necesita conexión."
      }
      remove={
        <button
          className="n-button e-remove"
          disabled={!salon.online}
          onClick={() => {
            salon.removeTable(name);
            onGone();
          }}
        >
          Quitar mesa
        </button>
      }
      onDone={onDone}
    />
  );
}

function AddArea({
  salon,
  adding,
  setAdding,
  onAdded,
}: {
  salon: SalonConfig;
  adding: boolean;
  setAdding: (b: boolean) => void;
  onAdded: (id: string) => void;
}) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string>();
  return adding ? (
    <form
      className="e-inline"
      onSubmit={(e) => {
        e.preventDefault();
        const r = salon.addArea(name);
        setError(r.error);
        if (r.id) {
          setAdding(false);
          setName("");
          onAdded(r.id);
        }
      }}
    >
      <input
        className="i-in"
        aria-label="Nombre del área"
        placeholder="Nombre del área"
        autoFocus
        value={name}
        aria-invalid={!!error}
        onChange={(e) => setName(e.target.value)}
        onBlur={() => !name.trim() && setAdding(false)}
      />
      <button className="n-button">Crear</button>
      {error && <span data-error>{error}</span>}
    </form>
  ) : (
    <button className="n-button" onClick={() => setAdding(true)}>
      + Área
    </button>
  );
}

// Preview: the Inicio floor on a grid of cells. An area is any set of cells (a rectangle, an L...). Tap an area to
// select it, then drag a rectangle: from a free cell to add, from one of its own empty cells to release.
// Tables drag to any empty cell; an area's name drags the whole area. Actions (rename, type, remove, clear) live in
// a bar fixed under the floor; there is always undo.
type Drag = { name: string; dx: number; dy: number; over: string | null };
type Marquee = {
  mode: "add" | "remove";
  x0: number;
  y0: number;
  x1: number;
  y1: number;
};

const rectCells = (m: Marquee): Pos[] => {
  const out: Pos[] = [];
  for (let y = Math.min(m.y0, m.y1); y <= Math.max(m.y0, m.y1); y++)
    for (let x = Math.min(m.x0, m.x1); x <= Math.max(m.x0, m.x1); x++) out.push({ x, y });
  return out;
};
const count = (n: number, word: string) => `${n} ${n === 1 ? word : `${word}s`}`;
const sides: [string, number, number][] = [
  ["t", 0, -1],
  ["r", 1, 0],
  ["b", 0, 1],
  ["l", -1, 0],
];

// Mover / Recortar: one segmented tool, icon + label (the key is in the tooltip). The thumb slides; in Recortar it turns to the warning tint,
// like the area's edge on the floor. V / X switch it while an area is selected.
const MoveIcon = () => (
  <svg className="e-ico" viewBox="0 0 20 20" aria-hidden="true">
    <path d="M10 2v16M2 10h16M10 2 7.5 4.5M10 2l2.5 2.5M10 18l-2.5-2.5M10 18l2.5-2.5M2 10l2.5-2.5M2 10l2.5 2.5M18 10l-2.5-2.5M18 10l-2.5 2.5" />
  </svg>
);
const CutIcon = () => (
  <svg className="e-ico" viewBox="0 0 20 20" aria-hidden="true">
    <circle cx="5.5" cy="14.5" r="2.5" />
    <circle cx="14.5" cy="14.5" r="2.5" />
    <path d="M7.3 12.7 15 3M12.7 12.7 5 3" />
  </svg>
);
function ModeControl({
  trim,
  setTrim,
  disabled,
}: {
  trim: boolean;
  setTrim: (b: boolean) => void;
  disabled: boolean;
}) {
  return (
    <div
      className="e-mode"
      role="radiogroup"
      aria-label="Al tocar el área"
      data-trim={trim ? "" : undefined}
    >
      <span className="e-mode-thumb" aria-hidden="true" />
      {(
        [
          [false, "Mover", "V", <MoveIcon key="m" />],
          [true, "Recortar", "X", <CutIcon key="c" />],
        ] as const
      ).map(([v, label, key, icon]) => (
        <button
          key={label}
          role="radio"
          aria-checked={trim === v}
          aria-keyshortcuts={key}
          title={`${label} (${key})`}
          disabled={disabled}
          onClick={() => setTrim(v)}
        >
          {icon}
          {label}
        </button>
      ))}
    </div>
  );
}

export function Mesas({ salon }: { salon: SalonConfig }) {
  const [sel, setSel] = useState<string | null>(null); // selected table
  const [active, setActive] = useState<string | null>(null); // selected area
  const [drag, setDrag] = useState<Drag | null>(null);
  const [areaDrag, setAreaDrag] = useState<{
    id: string;
    dx: number;
    dy: number;
    tx: number;
    ty: number;
  } | null>(null);
  const [marquee, setMarquee] = useState<Marquee | null>(null);
  // Recortar: pressing the selected area's own cells releases them instead of moving the area (Shift does it too).
  const [trim, setTrim] = useState(false);
  const floor = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const justDragged = useRef(false);
  // V / X switch Mover / Recortar while an area is selected (not while typing).
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).matches("input, textarea") || e.metaKey || e.ctrlKey) return;
      if (e.key === "v" || e.key === "V") setTrim(false);
      else if (e.key === "x" || e.key === "X") setTrim(true);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [active]);
  // Where the dropped table was on screen (its center) when released; the next layout animates it from there.
  const landing = useRef<{ name: string; x: number; y: number } | null>(null);
  useLayoutEffect(() => {
    const l = landing.current;
    landing.current = null;
    const el = l && floor.current?.querySelector<HTMLElement>(`[data-name="${l.name}"]`);
    if (!l || !el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const r = el.getBoundingClientRect();
    const dx = l.x - (r.left + r.width / 2);
    const dy = l.y - (r.top + r.height / 2);
    if (Math.hypot(dx, dy) < 1) return;
    el.dataset.landing = ""; // keeps it above neighbouring cells while it travels
    el.animate(
      [
        {
          transform: `translate(${dx}px, ${dy}px) scale(1.06)`,
          boxShadow: "0 12px 28px rgba(0, 0, 0, 0.35)",
        },
        { transform: "none", boxShadow: "0 0 0 rgba(0, 0, 0, 0)" },
      ],
      { duration: 220, easing: "cubic-bezier(0.23, 1, 0.32, 1)" },
    ).finished.then(
      () => delete el.dataset.landing,
      () => delete el.dataset.landing,
    );
  });
  const act = salon.areas.find((a) => a.id === active);
  const [adding, setAdding] = useState(false);
  // The floor is as small as its structure (the store keeps it anchored at 1,1), plus spare columns/rows to grow into:
  // as many as the widest/tallest area, so any area can be dropped beside or below the rest. Spare tracks are always
  // rendered (same track count, so opening/closing animates) and open on demand: one while an area is selected or a
  // new one is being named, all of them while an area is moved or a rectangle is painted, none otherwise.
  const span = (axis: "x" | "y") =>
    Math.max(
      1,
      ...salon.areas.map(
        (a) =>
          Math.max(...a.cells.map((c) => c[axis])) - Math.min(...a.cells.map((c) => c[axis])) + 1,
      ),
    );
  const used = (axis: "x" | "y") =>
    Math.max(1, ...salon.areas.flatMap((a) => a.cells.map((c) => c[axis])));
  const cols = Math.min(FLOOR_COLS, used("x"));
  const rows = Math.min(FLOOR_MAX_ROWS, used("y"));
  const extraCols = Math.min(FLOOR_COLS - cols, span("x"));
  const extraRows = Math.min(FLOOR_MAX_ROWS - rows, span("y"));
  const opening = (extra: number) =>
    areaDrag || marquee ? extra : act || adding ? Math.min(1, extra) : 0;
  const tracks = (n: number, extra: number, size: string, inUse: string) =>
    [
      `repeat(${n}, ${inUse})`,
      ...Array.from({ length: extra }, (_, i) => (i < opening(extra) ? size : "0px")),
    ].join(" ");
  const width = cols + extraCols;
  // An area can land past the visible columns (new, or moved): bring it into view once its columns have opened.
  const reveal = () =>
    setTimeout(
      () =>
        // last cell = bottom-right of the area, so the whole area (up to the view's width) ends up visible
        [...(floor.current?.querySelectorAll("[data-active]") ?? [])].at(-1)?.scrollIntoView({
          block: "nearest",
          inline: "nearest",
          behavior: "smooth",
        }),
      240,
    );
  function select(id: string | null) {
    if (id !== active) setTrim(false);
    setActive(id);
  }
  const table = salon.tables.find((t) => t.name === sel);
  const dragKind = drag && salon.tables.find((t) => t.name === drag.name)?.kind;

  function cellAt(x: number, y: number) {
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-x]");
    return el
      ? {
          x: +el.dataset.x!,
          y: +el.dataset.y!,
          owned: el.dataset.owned !== undefined,
          busy: el.dataset.busy !== undefined,
        }
      : null;
  }
  // Listen on window, not on the pressed element: a lifted area has pointer-events:none and the grid re-renders under
  // the pointer, so element listeners/capture can miss the pointerup and leave the area stuck in the air.
  function track(
    e: PointerEvent<HTMLElement>,
    onMove: (dx: number, dy: number, ev: globalThis.PointerEvent) => void,
    onEnd: (ev: globalThis.PointerEvent) => void,
  ) {
    const { clientX: sx, clientY: sy, pointerId } = e;
    const sc = scroller.current!;
    const sl0 = sc.scrollLeft;
    // Near the scroller's left/right edge the floor scrolls; the scrolled distance counts as pointer movement, so what
    // is dragged stays under the pointer. ponytail: scrolls only while the pointer moves, rAF loop if that feels slow.
    const move = (ev: globalThis.PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const r = sc.getBoundingClientRect();
      if (ev.clientX > r.right - 48) sc.scrollLeft += 16;
      else if (ev.clientX < r.left + 48) sc.scrollLeft -= 16;
      onMove(ev.clientX - sx + sc.scrollLeft - sl0, ev.clientY - sy, ev);
    };
    const end = (ev: globalThis.PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      onEnd(ev);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  }

  // The table is hit-tested from its own center (not the pointer), so the highlighted cell is the one it sits over.
  // On release it settles into its cell, or back home when the drop is not valid, instead of jumping.
  function dragTable(e: PointerEvent<HTMLElement>, name: string) {
    e.stopPropagation();
    if (!salon.online || e.button !== 0) return;
    const btn = e.currentTarget;
    const r0 = btn.getBoundingClientRect();
    const ox = e.clientX - (r0.left + r0.width / 2);
    const oy = e.clientY - (r0.top + r0.height / 2);
    const target = (ev: globalThis.PointerEvent) => {
      const c = cellAt(ev.clientX - ox, ev.clientY - oy);
      return c?.owned && !c.busy ? c : null;
    };
    let moved = false;
    track(
      e,
      (dx, dy, ev) => {
        if (!moved && Math.hypot(dx, dy) < 6) return;
        moved = true;
        const c = target(ev);
        setDrag({ name, dx, dy, over: c ? `${c.x}:${c.y}` : null });
      },
      (ev) => {
        if (!moved) return;
        const r = floor.current?.querySelector(`[data-name="${name}"]`)?.getBoundingClientRect();
        if (r)
          landing.current = {
            name,
            x: r.left + r.width / 2,
            y: r.top + r.height / 2,
          };
        setDrag(null);
        justDragged.current = true;
        setTimeout(() => (justDragged.current = false), 50);
        const c = ev.type === "pointerup" ? target(ev) : null;
        if (c) {
          salon.moveTable(name, c.x, c.y);
          setSel(name);
          select(salon.owner(c.x, c.y)?.id ?? null);
        }
      },
    );
  }

  // Like a table: the area lifts and follows the pointer; the cells it would take show where it lands.
  // Grab it anywhere (name or any cell of it); a tap without moving calls onTap.
  function dragArea(e: PointerEvent<HTMLElement>, id: string, onTap?: () => void) {
    e.stopPropagation();
    if (!salon.online || e.button !== 0 || (e.target as HTMLElement).closest("input, button"))
      return;
    e.preventDefault();
    const size = floor.current!.querySelector("[data-x]")!.getBoundingClientRect();
    let moved = false;
    let tx = 0;
    let ty = 0;
    select(id);
    setSel(null);
    track(
      e,
      (dx, dy) => {
        if (!moved && Math.hypot(dx, dy) < 6) return;
        moved = true;
        tx = Math.round(dx / size.width);
        ty = Math.round(dy / size.height);
        setAreaDrag({ id, dx, dy, tx, ty });
      },
      (ev) => {
        setAreaDrag(null);
        if (!moved) onTap?.();
        else if (ev.type === "pointerup" && (tx || ty) && salon.shiftArea(id, tx, ty)) reveal();
      },
    );
  }

  // Press on a cell: selects its area; on the selected area, shapes it (drag) or adds a table / cell (tap).
  function pressCell(e: PointerEvent<HTMLElement>) {
    const t = e.target as HTMLElement;
    if (!salon.online || e.button !== 0 || t.closest(".t-sil, .e-ahead")) return;
    const start = cellAt(e.clientX, e.clientY);
    if (!start) return;
    const o = salon.owner(start.x, start.y);
    // On an area: drag moves it, a tap selects it (or puts a table on an empty cell when it was already selected).
    // In Recortar (or with Shift) the selected area's own cells are released instead.
    if (o && !((trim || e.shiftKey) && o.id === active)) {
      const wasActive = o.id === active;
      dragArea(e, o.id, () => {
        if (!wasActive || start.busy) return;
        const name = salon.nextName();
        salon.addTable(start.x, start.y, name);
        setSel(name);
      });
      return;
    }
    if (!o && (!active || trim)) return; // Recortar only releases cells
    const id = active!;
    const mode = o ? "remove" : "add";
    let dragged = false;
    let last: Marquee = {
      mode,
      x0: start.x,
      y0: start.y,
      x1: start.x,
      y1: start.y,
    };
    track(
      e,
      (dx, dy, ev) => {
        if (!dragged && Math.hypot(dx, dy) < 6) return;
        dragged = true;
        const c = cellAt(ev.clientX, ev.clientY);
        if (!c) return;
        last = { ...last, x1: c.x, y1: c.y };
        setMarquee(last);
      },
      () => {
        setMarquee(null);
        salon.paint(id, dragged ? rectCells(last) : [start], mode);
      },
    );
  }

  // cells of the same area in a row, starting at (x, y)
  const run = (id: string, x: number, y: number) => {
    let n = 1;
    while (salon.owner(x + n, y)?.id === id) n++;
    return n;
  };
  const first = new Map(
    salon.areas.map((a) => [a.id, [...a.cells].sort((p, q) => p.y - q.y || p.x - q.x)[0]] as const),
  );
  // Cells the dragged area would take: "ok" if it fits there, "bad" if not.
  const targets = new Map<string, string>();
  if (areaDrag && (areaDrag.tx || areaDrag.ty)) {
    const dragged = salon.areas.find((a) => a.id === areaDrag.id);
    const verdict = salon.canShift(areaDrag.id, areaDrag.tx, areaDrag.ty) ? "ok" : "bad";
    for (const c of dragged?.cells ?? [])
      targets.set(`${c.x + areaDrag.tx}:${c.y + areaDrag.ty}`, verdict);
  }
  const inMarquee = (x: number, y: number) =>
    marquee &&
    x >= Math.min(marquee.x0, marquee.x1) &&
    x <= Math.max(marquee.x0, marquee.x1) &&
    y >= Math.min(marquee.y0, marquee.y1) &&
    y <= Math.max(marquee.y0, marquee.y1);

  const offline = "Sin conexión: puedes ver el plano; cambiarlo necesita conexión.";
  const tablesIn = (cells: Pos[]) =>
    salon.tables.filter((t) => cells.some((c) => c.x === t.x && c.y === t.y)).length;
  // Tools for the selection, on top next to Deshacer / + Área: a table's type, or an area's mode and + Mesa.
  const tools = table ? (
    <div className="e-kinds-row" role="radiogroup" aria-label="Tipo de mesa">
      {(Object.keys(kinds) as Kind[]).map((k) => (
        <button
          key={k}
          role="radio"
          aria-checked={k === table.kind}
          title={`${kinds[k].label} · ${kinds[k].seats} sillas`}
          aria-label={`${kinds[k].label}, ${kinds[k].seats} sillas`}
          disabled={!salon.online}
          onClick={() => salon.editTable(table.name, { name: table.name, kind: k })}
        >
          <Glyph kind={k} />
        </button>
      ))}
    </div>
  ) : act ? (
    <>
      <ModeControl trim={trim} setTrim={setTrim} disabled={!salon.online} />
      <button
        className="n-button"
        disabled={!salon.online}
        onClick={() => {
          const spot = act.cells.find((c) => !salon.tables.some((t) => t.x === c.x && t.y === c.y));
          if (!spot) return;
          const name = salon.nextName();
          salon.addTable(spot.x, spot.y, name);
          setSel(name);
        }}
      >
        + Mesa
      </button>
    </>
  ) : null;
  // What is selected and how to finish; same three zones in every state.
  const actions = table ? (
    <TableQuick
      key={table.name}
      salon={salon}
      name={table.name}
      kind={table.kind}
      area={salon.owner(table.x, table.y)?.name ?? ""}
      onGone={() => setSel(null)}
      onRename={setSel}
      onDone={() => {
        setSel(null);
        select(null);
      }}
    />
  ) : act ? (
    <BarRows
      who={<b className="e-who-name">{act.name}</b>}
      meta={`${count(act.cells.length, "casilla")} · ${count(tablesIn(act.cells), "mesa")}`}
      hint={
        !salon.online
          ? offline
          : trim
            ? "Toca o arrastra sobre sus casillas vacías para soltarlas."
            : "Arrástrala para moverla. Toca una casilla libre para ampliarla."
      }
      remove={
        <button
          className="n-button e-remove"
          disabled={!salon.online}
          onClick={() => {
            salon.removeArea(act.id);
            select(null);
          }}
        >
          Eliminar área
        </button>
      }
      onDone={() => select(null)}
    />
  ) : (
    <BarRows
      who={<b className="e-who-name">Plano</b>}
      meta={`${count(salon.areas.length, "área")} · ${count(salon.tables.length, "mesa")}`}
      hint={
        salon.online
          ? "Toca un área para darle forma o moverla. Arrastra una mesa para cambiarla de casilla."
          : offline
      }
    />
  );

  return (
    <div className="n-page e-mesas">
      <Head title="Mesas" lede="Así se ve el plano en Mesas e Inicio." />
      {/* Toolbar over the floor: the selection's tools on the left (they appear with it), the plan's on the right. */}
      <div className="e-toolbar">
        <div className="e-tools">{tools}</div>
        <div className="e-tools">
          <button className="n-button" disabled={!salon.canUndo} onClick={() => salon.undo()}>
            Deshacer
          </button>
          <AddArea
            salon={salon}
            adding={adding}
            setAdding={setAdding}
            onAdded={(id) => {
              select(id);
              reveal();
            }}
          />
        </div>
      </div>
      <div ref={scroller} className="e-floor-scroll">
        <div
          ref={floor}
          className="e-floor"
          data-select="estado"
          data-dragging={drag ? "" : undefined}
          data-moving={areaDrag ? "" : undefined}
          data-shaping={act ? "" : undefined}
          data-trim={act && trim && !table ? "" : undefined}
          style={{
            gridTemplateColumns: tracks(cols, extraCols, "var(--col)", "var(--col)"),
            gridTemplateRows: tracks(rows, extraRows, "var(--row)", "auto"),
            ["--fit" as string]: FLOOR_FIT,
          }}
          onPointerDown={pressCell}
        >
          {Array.from({ length: (rows + extraRows) * width }, (_, n) => {
            const x = (n % width) + 1;
            const y = Math.floor(n / width) + 1;
            const a = salon.owner(x, y);
            const t = salon.tables.find((q) => q.x === x && q.y === y);
            const edge = a
              ? sides
                  .filter(([, dx, dy]) => salon.owner(x + dx, y + dy)?.id !== a.id)
                  .map(([k]) => k)
                  .join(" ")
              : "";
            const label = a && first.get(a.id)!.x === x && first.get(a.id)!.y === y ? a : null;
            const mine = !!t && drag?.name === t.name;
            return (
              <div
                key={`${x}:${y}`} // by position: the same cell keeps its node while the floor grows or shrinks
                className="e-sq"
                data-x={x}
                data-y={y}
                data-spare={x > cols || y > rows ? "" : undefined}
                data-i={a ? salon.areas.indexOf(a) : undefined}
                data-owned={a ? "" : undefined}
                data-busy={t ? "" : undefined}
                data-edge={edge}
                data-active={a && a.id === active ? "" : undefined}
                data-lifted={a && a.id === areaDrag?.id ? "" : undefined}
                data-target={targets.get(`${x}:${y}`)}
                data-preview={inMarquee(x, y) ? marquee!.mode : undefined}
                data-drop={drag?.over === `${x}:${y}` ? "" : undefined}
                style={{
                  gridColumn: x,
                  gridRow: y,
                  ...(a && a.id === areaDrag?.id
                    ? {
                        transform: `translate(${Math.round(areaDrag.dx)}px, ${Math.round(areaDrag.dy)}px)`,
                      }
                    : null),
                }}
              >
                {label && (
                  <header
                    className="e-ahead"
                    // spans the area's top run of cells, not just the first one
                    style={{
                      right: `calc(0.5rem - ${run(label.id, x, y) - 1} * 100%)`,
                    }}
                    onPointerDown={(e) => dragArea(e, label.id)}
                  >
                    <span className="e-grip" aria-hidden="true">
                      ⠿
                    </span>
                    <input
                      className="e-aname"
                      aria-label="Nombre del área"
                      value={label.name}
                      onFocus={() => select(label.id)}
                      onChange={(e) => salon.rename(label.id, e.target.value)}
                    />
                  </header>
                )}
                {t ? (
                  <button
                    className="t-sil"
                    data-kind={t.kind}
                    data-name={t.name}
                    data-state="free"
                    data-lifted={mine ? "" : undefined}
                    style={
                      mine
                        ? {
                            transform: `translate(${drag.dx}px, ${drag.dy}px) scale(1.06)`,
                          }
                        : undefined
                    }
                    aria-pressed={sel === t.name}
                    aria-label={`${t.name}, ${kinds[t.kind].label.toLowerCase()} de ${kinds[t.kind].seats}`}
                    onPointerDown={(e) => dragTable(e, t.name)}
                    onClick={() => {
                      if (justDragged.current) return;
                      setSel(sel === t.name ? null : t.name);
                      select(a?.id ?? null);
                    }}
                  >
                    <span className="t-sil-art">
                      <Glyph kind={t.kind} />
                      <b>{t.name.slice(-2)}</b>
                    </span>
                    <small className="t-free">{kinds[t.kind].label}</small>
                  </button>
                ) : a ? (
                  <span className="e-slot" aria-hidden="true">
                    {dragKind && drag?.over === `${x}:${y}` ? (
                      <Glyph kind={dragKind} />
                    ) : trim && a.id === active ? (
                      "−"
                    ) : (
                      "+"
                    )}
                  </span>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
      <div className="e-bar">{actions}</div>
    </div>
  );
}
