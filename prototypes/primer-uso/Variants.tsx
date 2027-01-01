import { useState, type ReactNode } from "react";
import { money } from "../marco/demo";
import type { Frame } from "../marco/ui";
import { Shell } from "../inicio/Shell";
import { homes } from "../inicio/Homes";
import { navAreas } from "../inicio/salon";
import type { Start } from "./data";
import type { Import } from "./importer";
import {
  AddProduct,
  Card,
  Floor,
  Later,
  ProductList,
  RegisterForm,
  SellButton,
  Sold,
  TablesForm,
  Ticket,
} from "./parts";
import { Failed, Reading, RowFields, Source, Sources, leftOut, sourceTitle } from "./sources";

export type VariantProps = { s: Start; im: Import; frame: Frame; mount: number };
const nav = navAreas.filter(
  ({ id }) => id === "inicio" || id === "mesas" || id === "configuracion",
);

// Inicio's Panel: header, work on the left, one card fixed on the right.
function Panel({
  summary,
  plan,
  side,
  below,
}: {
  summary: ReactNode;
  plan: ReactNode;
  side: ReactNode;
  below?: ReactNode;
}) {
  return (
    <div className="h-panel">
      <header className="n-head h-head">
        <p className="n-eyebrow">Jueves 10 de diciembre · Primer día</p>
        <h1>Salón</h1>
        <p className="e-summary">{summary}</p>
      </header>
      <div className="h-split">
        <section className="n-section h-plan">{plan}</section>
        <aside className="h-side">{side}</aside>
        <div className="h-below">{below}</div>
      </div>
    </div>
  );
}

// The draft takes over both columns in place: rows on the left, the original on the right.
function Review({ im, onDone }: { im: Import; onDone: () => void }) {
  const [mark, setMark] = useState<string | null>(() => im.rows.find((r) => r.doubt)?.id ?? null);
  // Fixed order from the first render, so a row does not jump away once its doubt is solved.
  const [order] = useState(() =>
    [...im.rows].sort((a, b) => Number(!!b.doubt) - Number(!!a.doubt)).map((r) => r.id),
  );
  const doubts = im.rows.filter((r) => r.doubt).length;
  return (
    <Panel
      summary={
        <>
          Encontré <b>{im.rows.length} productos</b> y <b>{im.tables} mesas</b>. Nada se guarda
          hasta que lo apruebes.
        </>
      }
      plan={
        <>
          <header className="n-section-head">
            <h2>Por importar</h2>
            <p className="n-count">{doubts ? `${doubts} por revisar` : "Sin dudas"}</p>
          </header>
          <ul className="q-list">
            {order.map((id) => {
              const row = im.rows.find((r) => r.id === id);
              return (
                row && (
                  <li key={id} onPointerEnter={() => setMark(id)}>
                    <RowFields im={im} row={row} onFocus={() => setMark(id)} />
                  </li>
                )
              );
            })}
            <li>
              <label className="q-tables">
                Mesas encontradas
                <input
                  className="i-in"
                  type="number"
                  min={0}
                  max={40}
                  value={im.tables}
                  onChange={(e) => im.setTables(Math.min(40, Math.max(0, +e.target.value)))}
                />
              </label>
            </li>
          </ul>
        </>
      }
      side={
        <Card eyebrow="Original" title={sourceTitle[im.source]}>
          {leftOut(im) && <p className="n-help">{leftOut(im)}</p>}
          <div className="h-detail-actions">
            <button className="n-button" onClick={im.restart}>
              Descartar
            </button>
            <button
              className="n-primary"
              disabled={!im.online}
              onClick={() => im.approve() && onDone()}
            >
              Crear {im.good.length} productos
            </button>
          </div>
          <div className="q-original">
            <Source kind={im.source} mark={mark} />
          </div>
        </Card>
      }
    />
  );
}

type StepId = "productos" | "caja" | "mesas";
function Inicio({ s, im }: { s: Start; im: Import }) {
  const [open, setOpen] = useState<StepId | "venta">("productos");
  const first = !s.sales.length;
  const next = () => setOpen(s.opening === null ? "caja" : "venta");
  const reading = im.phase === "reading";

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

  const steps: { id: StepId; name: string; detail: string; done: boolean; need: boolean }[] = [
    {
      id: "productos",
      name: "Lo que vendes",
      detail: reading
        ? "Leyendo…"
        : s.products.length
          ? `${s.products.length} en el catálogo`
          : "Aún sin productos",
      done: !!s.products.length,
      need: true,
    },
    {
      id: "caja",
      name: "Caja",
      detail: s.opening === null ? "Cerrada" : `Abierta con ${money(s.opening)}`,
      done: s.opening !== null,
      need: true,
    },
    {
      id: "mesas",
      name: "Mesas",
      detail: s.tables === null ? "Sin crear" : s.tables ? `${s.tables} mesas` : "Sin mesas",
      done: s.tables !== null,
      need: false,
    },
  ];
  const missing = [
    !s.products.length && "lo que vendes",
    s.opening === null && "abrir la caja",
  ].filter(Boolean);
  function pick(id: StepId) {
    setOpen(id);
    if (id !== "productos" || s.products.length || reading) return;
    im.restart();
    requestAnimationFrame(() => document.getElementById("q-paste")?.focus());
  }

  const side =
    s.receipt || (open === "venta" && s.ready) ? (
      <Ticket s={s} />
    ) : open === "caja" ? (
      <Card eyebrow="Necesario para vender" title="Caja">
        {s.opening === null ? (
          <RegisterForm s={s} onDone={() => setOpen(s.products.length ? "venta" : "productos")} />
        ) : (
          <p className="h-empty">Abierta con {money(s.opening)}.</p>
        )}
      </Card>
    ) : open === "mesas" ? (
      <Card eyebrow="Opcional" title="Mesas">
        <TablesForm s={s} onDone={() => setOpen(s.products.length ? "caja" : "productos")} />
      </Card>
    ) : (
      <Card eyebrow="Necesario para vender" title="Lo que vendes">
        {reading ? (
          <Reading kind={im.source} />
        ) : im.phase === "failed" ? (
          <Failed im={im} onLater={() => setOpen("caja")} />
        ) : im.phase === "done" ? (
          <>
            <ProductList s={s} />
            <AddProduct s={s} />
          </>
        ) : (
          <Sources im={im} s={s} onManual={next} />
        )}
      </Card>
    );

  return (
    <Panel
      summary={
        !first ? (
          <>
            Caja abierta. <b>{s.sales.length} tickets directos</b> cobrados.
          </>
        ) : s.ready ? (
          <>
            Ya puedes hacer <b>tu primera venta</b>.
          </>
        ) : (
          <>
            Para tu primera venta falta <b>{missing.join(" y ")}</b>.
          </>
        )
      }
      plan={
        <>
          <header className="n-section-head">
            <h2>{first ? "Para empezar" : "Mesas"}</h2>
            <SellButton disabled={!s.ready} onClick={() => setOpen("venta")} />
          </header>
          {first ? (
            <ul>
              {steps.map((step) => (
                <li key={step.id}>
                  <button
                    className="n-row q-step"
                    aria-pressed={open === step.id}
                    onClick={() => pick(step.id)}
                  >
                    <span className="n-row-name">
                      {step.name}
                      <small>{step.detail}</small>
                    </span>
                    {step.done ? (
                      <span className="n-state" data-tone="ok">
                        Listo
                      </span>
                    ) : step.need ? (
                      <span className="n-state" data-tone="warn">
                        Falta
                      </span>
                    ) : (
                      <span className="n-count">Opcional</span>
                    )}
                    {step.id === "productos" && !step.done && !reading ? (
                      <span className="n-primary q-call">Importar</span>
                    ) : (
                      <span />
                    )}
                  </button>
                </li>
              ))}
            </ul>
          ) : s.tables ? (
            <Floor count={s.tables} />
          ) : (
            <p className="h-empty">Este negocio no atiende en mesas.</p>
          )}
        </>
      }
      side={side}
      below={
        <>
          {!first && <Sold s={s} />}
          <Later s={s} />
        </>
      }
    />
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
