import { useLayoutEffect, useRef, useState } from "react";
import { Banknote, ChevronRight, WifiOff } from "lucide-react";
import { BusinessFrame } from "@/business/business-frame";
import "@/index.css";
import { Notice } from "./cash-ui";
import { Pulso } from "./pulso";
import { Libro } from "./libro";
import { Relevo } from "./relevo";
import { Registro } from "./registro";
import { Cuadre } from "./cuadre";
import { Bitacora } from "./bitacora";
import { scenarios, useCashDemo, type Scenario } from "./demo";
import "./cash.css";
import "./book.css";
import "./picker.css";

const original = new URLSearchParams(location.search).get("r") === "1";
const variants = original
  ? [
      { name: "Pulso", View: Pulso },
      { name: "Libro", View: Libro },
      { name: "Relevo", View: Relevo },
    ]
  : [
      { name: "Registro", View: Registro },
      { name: "Cuadre", View: Cuadre },
      { name: "Bitácora", View: Bitacora },
    ];
const business = {
  name: "Café Laurel",
  accent: "menta",
  enabled_modules: ["pedidos", "mesas", "inventario", "gastos", "notas"],
};
const permissions = {
  "orders.write": true,
  "tables.write": true,
  "inventory.write": true,
  "expenses.write": true,
  "notes.write": true,
  "business.configure": true,
};

function initialVariant() {
  const requested = parseInt(new URLSearchParams(location.search).get("v") ?? "", 10);
  return requested >= 1 && requested <= variants.length ? requested - 1 : 0;
}

function CashWorkspace({
  scenario,
  current,
  onScenario,
}: {
  scenario: Scenario;
  current: number;
  onScenario: (scenario: Scenario) => void;
}) {
  const demo = useCashDemo(scenario);
  const { View } = variants[current];
  return (
    <BusinessFrame
      business={business}
      permissions={permissions}
      active="mesas"
      operator="Camila Gómez · Mostrador"
      pending={{ count: demo.pending, scope: "ventas" }}
    >
      <main id="business-content" tabIndex={-1} className="cash-workspace">
        <header className="cash-page-header">
          <div>
            <p className="cash-crumb">
              <Banknote size={16} aria-hidden="true" /> Mesas{" "}
              <ChevronRight size={13} aria-hidden="true" /> Operación del turno
            </p>
            <h1>Caja y turno</h1>
            <p className="cash-byline">
              Camila Gómez <span>·</span> Mostrador
              {!demo.online && (
                <span className="cash-page-offline">
                  <WifiOff size={14} aria-hidden="true" /> Sin conexión
                </span>
              )}
            </p>
          </div>
          <div className="cash-sample">
            <span>Prototipo · Datos de ejemplo</span>
            <a className="book-reference" href={original ? "./" : "?r=1&v=2"}>
              {original ? "Ver nueva ronda" : "Ver Libro original"}
            </a>
            <label>
              Escenario
              <select
                value={scenario}
                onChange={(event) => {
                  const next = scenarios.find(([id]) => id === event.target.value);
                  if (next) onScenario(next[0]);
                }}
              >
                {scenarios.map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </header>
        <div className="cash-feedback" role="status">
          {!demo.canManage && (
            <Notice warn>
              Solo lectura: este perfil puede consultar caja, pero no registrar movimientos ni
              cerrar el turno.
            </Notice>
          )}
          {demo.notice && <Notice>{demo.notice}</Notice>}
        </div>
        <View key={current} demo={demo} />
      </main>
    </BusinessFrame>
  );
}

export function Prototype() {
  const [current, setCurrent] = useState(initialVariant);
  const [scenario, setScenario] = useState<Scenario>("active");
  const picker = useRef<HTMLElement>(null);
  const highlight = useRef<HTMLSpanElement>(null);
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  const restoreScenario = useRef(false);

  useLayoutEffect(() => {
    if (restoreScenario.current) {
      document
        .querySelector<HTMLSelectElement>(".cash-sample select")
        ?.focus({ preventScroll: true });
      restoreScenario.current = false;
    }
  }, [scenario]);

  useLayoutEffect(() => {
    const node = picker.current;
    function moveHighlight() {
      const item = items.current[current];
      if (!item || !highlight.current) return;
      highlight.current.style.width = `${item.offsetWidth}px`;
      highlight.current.style.transform = `translateX(${item.offsetLeft}px)`;
    }
    moveHighlight();
    const url = new URL(location.href);
    url.searchParams.set("v", String(current + 1));
    history.replaceState(null, "", url);
    window.addEventListener("resize", moveHighlight);
    const frame = requestAnimationFrame(() =>
      requestAnimationFrame(() => node?.setAttribute("data-ready", "")),
    );
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", moveHighlight);
    };
  }, [current]);

  useLayoutEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (
        event.defaultPrevented ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.shiftKey
      )
        return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) ||
          target.isContentEditable ||
          target.closest("[role=dialog]"))
      )
        return;
      const number = parseInt(event.key, 10);
      if (number >= 1 && number <= variants.length) setCurrent(number - 1);
      else if (event.key === "ArrowRight") setCurrent((current) => (current + 1) % variants.length);
      else if (event.key === "ArrowLeft")
        setCurrent((current) => (current - 1 + variants.length) % variants.length);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
      <CashWorkspace
        key={scenario}
        current={current}
        scenario={scenario}
        onScenario={(next) => {
          restoreScenario.current = true;
          setScenario(next);
        }}
      />
      <nav className="proto-picker" aria-label="Prototype variants" ref={picker}>
        <span className="proto-picker-highlight" aria-hidden="true" ref={highlight} />
        {variants.map(({ name }, index) => (
          <button
            key={name}
            className="proto-picker-item"
            data-active={current === index ? "" : undefined}
            aria-current={current === index ? "true" : undefined}
            ref={(element) => {
              items.current[index] = element;
            }}
            onClick={() => setCurrent(index)}
          >
            {name}
          </button>
        ))}
      </nav>
    </>
  );
}
