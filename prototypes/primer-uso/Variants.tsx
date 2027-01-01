import { useState, type ReactNode } from "react";
import { Check, Import as ImportIcon } from "lucide-react";
import { money } from "../marco/demo";
import type { Frame } from "../marco/ui";
import { Shell } from "../inicio/Shell";
import { homes } from "../inicio/Homes";
import { navAreas } from "../inicio/salon";
import type { Start } from "./data";
import type { Import } from "./importer";
import { AddProduct, Later, ProductList, RegisterForm, Running, TablesForm, Ticket } from "./parts";
import { Failed, Reading, RowFields, Source, Sources, leftOut } from "./sources";

export type VariantProps = { s: Start; im: Import; frame: Frame; mount: number };
const nav = navAreas.filter(
  ({ id }) => id === "inicio" || id === "mesas" || id === "configuracion",
);

function Head({ title, lede }: { title: string; lede: string }) {
  return (
    <header className="n-head">
      <p className="n-eyebrow">Café Laurel</p>
      <h1>{title}</h1>
      <p className="n-lede">{lede}</p>
    </header>
  );
}

// The draft takes over both columns in place: rows on the left, the original on the right.
function Review({ im, onDone }: { im: Import; onDone: () => void }) {
  const [mark, setMark] = useState<string | null>(() => im.rows.find((r) => r.doubt)?.id ?? null);
  // Fixed order from the first render, so a row does not jump away once its doubt is solved.
  const [order] = useState(() =>
    [...im.rows].sort((a, b) => Number(!!b.doubt) - Number(!!a.doubt)).map((r) => r.id),
  );
  return (
    <div className="p-split">
      <div>
        <Head title="Revisa antes de guardar" lede="Nada se guarda hasta que lo apruebes." />
        <div className="p-stack">
          {order.map((id) => {
            const row = im.rows.find((r) => r.id === id);
            return (
              row && (
                <div key={id} onPointerEnter={() => setMark(id)}>
                  <RowFields im={im} row={row} onFocus={() => setMark(id)} />
                </div>
              )
            );
          })}
          <label className="q-tables">
            <span>Mesas encontradas</span>
            <input
              className="i-in"
              type="number"
              min={0}
              max={40}
              value={im.tables}
              onChange={(e) => im.setTables(Math.min(40, Math.max(0, +e.target.value)))}
            />
          </label>
        </div>
        <div className="q-bar">
          <p className="n-help">{leftOut(im) || "Todo listo para guardar."}</p>
          <button className="n-button" onClick={im.restart}>
            Descartar
          </button>
          <button
            className="n-primary"
            disabled={!im.online}
            onClick={() => im.approve() && onDone()}
          >
            Crear {im.good.length} productos{im.tables ? ` y ${im.tables} mesas` : ""}
          </button>
        </div>
      </div>
      <aside>
        <Source kind={im.source} mark={mark} />
      </aside>
    </div>
  );
}

type StepId = "productos" | "caja" | "mesas";
function Inicio({ s, im }: { s: Start; im: Import }) {
  const [open, setOpen] = useState<StepId | "venta">("productos");
  const first = !s.sales.length;
  const next = () => setOpen(s.opening === null ? "caja" : "venta");
  const reading = im.phase === "reading";
  const steps: [StepId, string, string, boolean][] = [
    [
      "productos",
      "Agrega lo que vendes",
      reading
        ? "Leyendo…"
        : s.products.length
          ? `${s.products.length} en el catálogo`
          : "Necesario",
      !!s.products.length,
    ],
    [
      "caja",
      "Abre la caja",
      s.opening === null ? "Necesario" : `Abierta con ${money(s.opening)}`,
      s.opening !== null,
    ],
    [
      "mesas",
      "Crea tus mesas",
      s.tables === null ? "Opcional" : s.tables ? `${s.tables} mesas` : "Sin mesas",
      s.tables !== null,
    ],
  ];
  // The row's own shortcut into the import.
  const action = (id: StepId): ReactNode =>
    id === "productos" && !s.products.length && !reading ? (
      <button
        className="n-primary p-cta"
        disabled={!im.online}
        onClick={() => {
          setOpen("productos");
          im.restart();
          // The box is usually already on screen: put the cursor in it.
          requestAnimationFrame(() =>
            document.querySelector<HTMLElement>(".q-box textarea")?.focus(),
          );
        }}
      >
        <ImportIcon size={16} aria-hidden="true" /> Importar
      </button>
    ) : null;

  if (im.phase === "draft")
    return (
      <Review
        im={im}
        onDone={() => {
          next();
          window.scrollTo(0, 0);
        }}
      />
    );
  return (
    <div className="p-split">
      <div>
        <Head
          title={first ? "Para empezar" : "Salón"}
          lede={
            !first
              ? "Caja abierta."
              : s.ready
                ? "Ya puedes hacer la primera venta."
                : "Dos pasos y puedes vender."
          }
        />
        {first ? (
          <>
            <ul className="p-steps">
              {steps.map(([id, name, detail, done]) => (
                <li key={id} data-active={open === id || undefined}>
                  <button
                    className="p-pick"
                    aria-pressed={open === id}
                    data-done={done || undefined}
                    onClick={() => setOpen(id)}
                  >
                    <span className="p-mark" aria-hidden="true">
                      {done && <Check size={14} />}
                    </span>
                    <span>
                      {name}
                      <small>{detail}</small>
                    </span>
                  </button>
                  {action(id)}
                </li>
              ))}
            </ul>
            <button
              className="n-primary p-wide"
              disabled={!s.ready}
              onClick={() => setOpen("venta")}
            >
              Hacer la primera venta
            </button>
          </>
        ) : (
          <Running s={s} onSell={() => setOpen("venta")} />
        )}
        <Later s={s} />
      </div>
      <aside className="p-open">
        {s.receipt || (open === "venta" && s.ready) ? (
          <Ticket s={s} />
        ) : open === "productos" ? (
          <>
            <h2>Lo que vendes</h2>
            {reading ? (
              <Reading kind={im.source} />
            ) : im.phase === "failed" ? (
              <Failed im={im} onManual={() => setOpen("caja")} />
            ) : im.phase === "done" ? (
              <>
                <ProductList s={s} />
                <AddProduct s={s} />
              </>
            ) : (
              <Sources im={im} s={s} onManual={next} />
            )}
          </>
        ) : open === "caja" ? (
          <>
            <h2>Caja</h2>
            {s.opening === null ? (
              <RegisterForm
                s={s}
                onDone={() => setOpen(s.products.length ? "venta" : "productos")}
              />
            ) : (
              <p className="h-empty">Abierta con {money(s.opening)}.</p>
            )}
          </>
        ) : open === "mesas" ? (
          <>
            <h2>Mesas</h2>
            <TablesForm
              s={s}
              onDone={() =>
                setOpen(!s.products.length ? "productos" : s.opening === null ? "caja" : "venta")
              }
            />
          </>
        ) : null}
      </aside>
    </div>
  );
}

// The app shell with Inicio (and Mesas) replaced; a new business only has sales turned on.
function Lista({ s, im, frame, mount }: VariantProps) {
  const { Home, Plan } = homes[0];
  const page = <Inicio s={s} im={im} />;
  return (
    <Shell
      frame={frame}
      mount={mount}
      Home={Home}
      Plan={Plan}
      nav={nav}
      pages={{ inicio: page, mesas: page }}
    />
  );
}

export const variants = [{ name: "Lista", View: Lista }];
