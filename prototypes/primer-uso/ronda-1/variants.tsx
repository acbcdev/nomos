import { useState, type ReactNode } from "react";
import { Check } from "lucide-react";
import { money } from "../../marco/demo";
import type { Frame } from "../../marco/ui";
import { Shell } from "../../inicio/shell";
import { homes } from "../../inicio/homes";
import { navAreas } from "../../inicio/salon";
import type { Start } from "../data";
import {
  AddProduct,
  Later,
  ProductList,
  RegisterForm,
  Running,
  TablesForm,
  Ticket,
} from "../parts";

export type VariantProps = { s: Start; frame: Frame; mount: number };
const nav = navAreas.filter(
  ({ id }) => id === "inicio" || id === "mesas" || id === "configuracion",
);

// The app shell with Inicio (and Mesas) replaced; a new business only has sales turned on.
function App({ frame, mount, children }: { frame: Frame; mount: number; children: ReactNode }) {
  const { Home, Plan } = homes[0];
  return (
    <Shell
      frame={frame}
      mount={mount}
      Home={Home}
      Plan={Plan}
      nav={nav}
      pages={{ inicio: children, mesas: children }}
    ></Shell>
  );
}

function Head({ title, lede }: { title: string; lede: string }) {
  return (
    <header className="n-head">
      <p className="n-eyebrow">Café Laurel</p>
      <h1>{title}</h1>
      <p className="n-lede">{lede}</p>
    </header>
  );
}

/* 1 · Guía: one question per screen, outside the app. Operation starts when it ends. */
const guideSteps = ["Productos", "Mesas", "Caja"];
export function Guia({ s, frame, mount }: VariantProps) {
  const [step, setStep] = useState(() => (!s.products.length ? 0 : s.opening === null ? 1 : 3));
  const [inside, setInside] = useState(false);
  const [selling, setSelling] = useState(true);

  if (inside)
    return (
      <App frame={frame} mount={mount}>
        <div className="p-split">
          <div>
            <Head
              title="Salón"
              lede={
                s.ready ? "Caja abierta. Ya puedes vender." : "Falta configurar antes de vender."
              }
            />
            {!s.ready && (
              <button className="n-primary" onClick={() => setInside(false)}>
                Retomar la guía
              </button>
            )}
            {s.ready && <Running s={s} onSell={() => setSelling(true)} />}
            {!!s.sales.length && <Later s={s} />}
          </div>
          <aside>{s.ready && (selling || s.receipt) && <Ticket s={s} />}</aside>
        </div>
      </App>
    );

  return (
    <main className="p-guide">
      <header className="p-guide-top">
        <p className="s-wordmark">Nomos</p>
        <button className="n-button" onClick={() => setInside(true)}>
          Terminar después
        </button>
      </header>
      {step < 3 && (
        <ol className="p-progress" aria-label="Pasos">
          {guideSteps.map((name, i) => (
            <li
              key={name}
              aria-current={i === step ? "step" : undefined}
              data-done={i < step || undefined}
            >
              {name}
            </li>
          ))}
        </ol>
      )}
      <div className="p-guide-body" key={step}>
        {step === 0 && (
          <>
            <h1>¿Qué vendes?</h1>
            <p className="n-lede">
              Con un producto basta para empezar. El resto lo agregas cuando quieras.
            </p>
            <ProductList s={s} />
            <AddProduct s={s} />
            <div className="p-guide-actions">
              <button
                className="n-primary p-wide"
                disabled={!s.products.length}
                onClick={() => setStep(1)}
              >
                Continuar
              </button>
            </div>
          </>
        )}
        {step === 1 && (
          <>
            <h1>¿Atiendes en mesas?</h1>
            <p className="n-lede">El lugar de cada una se acomoda después en Configuración.</p>
            <TablesForm s={s} onDone={() => setStep(s.opening === null ? 2 : 3)} />
            <button className="p-back" onClick={() => setStep(0)}>
              Volver
            </button>
          </>
        )}
        {step === 2 && (
          <>
            <h1>Abre la caja</h1>
            <p className="n-lede">
              Cuenta el efectivo que hay en el cajón. Sin caja abierta no se puede vender.
            </p>
            <RegisterForm s={s} onDone={() => setStep(3)} />
            <button className="p-back" onClick={() => setStep(1)}>
              Volver
            </button>
          </>
        )}
        {step === 3 && (
          <>
            <h1>Listo para vender</h1>
            <ul className="p-summary">
              <li>
                <Check size={16} aria-hidden="true" /> {s.products.length} productos
              </li>
              <li>
                <Check size={16} aria-hidden="true" />{" "}
                {s.tables ? `${s.tables} mesas` : "Sin mesas"}
              </li>
              <li>
                <Check size={16} aria-hidden="true" /> Caja abierta con {money(s.opening ?? 0)}
              </li>
            </ul>
            <button className="n-primary p-wide" onClick={() => setInside(true)}>
              Hacer la primera venta
            </button>
          </>
        )}
      </div>
    </main>
  );
}

/* 2 · Lista: inside the app from the start. Pending steps on the left, the chosen one on the right. */
type StepId = "productos" | "caja" | "mesas";
export function Lista({ s, frame, mount }: VariantProps) {
  const [open, setOpen] = useState<StepId | "venta">(() =>
    !s.products.length ? "productos" : s.opening === null ? "caja" : "venta",
  );
  const next = () => setOpen(s.opening === null ? "caja" : "venta");
  const steps: [StepId, string, string, boolean][] = [
    [
      "productos",
      "Agrega lo que vendes",
      s.products.length ? `${s.products.length} en el catálogo` : "Necesario",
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
  const first = !s.sales.length;
  return (
    <App frame={frame} mount={mount}>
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
                  <li key={id}>
                    <button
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
        <aside className="p-panel">
          {s.receipt || (open === "venta" && s.ready) ? (
            <Ticket s={s} />
          ) : open === "productos" ? (
            <>
              <h2>Lo que vendes</h2>
              <ProductList s={s} />
              <AddProduct s={s} />
              {!!s.products.length && (
                <button className="n-primary p-wide" onClick={next}>
                  Seguir
                </button>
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
    </App>
  );
}

/* 3 · Vendiendo: no setup screens. The first ticket builds the catalog and opens the register. */
export function Vendiendo({ s, frame, mount }: VariantProps) {
  const [opening, setOpening] = useState(false);
  const [resume, setResume] = useState(false); // go straight to the charge once the register opens
  const first = !s.sales.length;
  const [selling, setSelling] = useState(true);
  return (
    <App frame={frame} mount={mount}>
      <div className="p-split">
        <div>
          <Head
            title={first ? "Haz tu primera venta" : "Salón"}
            lede={
              first
                ? "Escribe qué vendes y cuánto vale. Queda guardado en el catálogo."
                : "Caja abierta."
            }
          />
          {first ? (
            <>
              <AddProduct s={s} onAdded={(name, price) => price && s.add(name, price)} />
              <ProductList s={s} />
            </>
          ) : (
            <>
              <Running s={s} onSell={() => setSelling(true)} />
              <Later s={s} />
            </>
          )}
        </div>
        <aside className="p-panel">
          {opening && s.opening === null ? (
            <>
              <p className="n-eyebrow">Antes de cobrar</p>
              <h2>¿Con cuánto empieza la caja?</h2>
              <RegisterForm
                s={s}
                label="Abrir caja"
                onDone={() => {
                  setResume(true);
                  setOpening(false);
                }}
              />
              <button className="p-back" onClick={() => setOpening(false)}>
                Volver al ticket
              </button>
            </>
          ) : (
            (first || selling || s.receipt) && (
              <Ticket
                s={s}
                startPaying={resume && first}
                title={first ? "Primer ticket" : "Nuevo ticket"}
                before={() => {
                  if (s.opening !== null) return true;
                  setOpening(true);
                  return false;
                }}
              />
            )
          )}
        </aside>
      </div>
    </App>
  );
}

export const variants = [
  { name: "Guía", View: Guia },
  { name: "Lista", View: Lista },
  { name: "Vendiendo", View: Vendiendo },
];
