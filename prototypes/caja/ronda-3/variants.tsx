import { useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { money } from "../../marco/demo";
import type { Area } from "../../marco/demo";
import type { Frame } from "../../marco/ui";
import { CajaBody } from "../parts";
import type { Caja } from "../caja";

// What each placement hands to Shell. The ledger inside is the same; only where it sits differs.
// Round 3 (Sección / Página / Hoja) is in ronda-2/ — discarded: «concept yes, place no».
export type Slots = {
  above?: ReactNode;
  mesasWrap?: (body: ReactNode) => ReactNode;
  idle?: ReactNode;
  top?: ReactNode;
};

const state = (caja: Caja) =>
  caja.register
    ? `Abierta desde las ${caja.register.openedAt}`
    : caja.closed
      ? "Cerrada"
      : "Por abrir";

// 1 · Barra del turno: a strip above every service page; opens in place.
function Strip({ caja, frame }: { caja: Caja; frame: Frame }) {
  const [open, setOpen] = useState(false);
  if (!["inicio", "mesas", "pedidos"].includes(frame.area)) return null;
  return (
    <section className="k-strip" aria-label="Caja">
      <button
        className="k-strip-line"
        aria-expanded={open}
        aria-controls="k-strip-body"
        onClick={() => setOpen(!open)}
      >
        <span
          className="n-state"
          data-tone={caja.register ? (caja.partial ? "warn" : "ok") : undefined}
        >
          Caja {state(caja).toLowerCase()}
        </span>
        {caja.register && <span className="n-amount k-strip-amount">{money(caja.expected)}</span>}
        <span className="k-strip-more">
          {open ? "Ocultar" : caja.register ? "Ver caja" : "Abrir caja"}
          <ChevronDown size={16} strokeWidth={1.6} aria-hidden="true" />
        </span>
      </button>
      {open && (
        <div id="k-strip-body" className="k-strip-body">
          <CajaBody caja={caja} compact />
        </div>
      )}
    </section>
  );
}
const barra = (caja: Caja, frame: Frame): Slots => ({
  above: <Strip caja={caja} frame={frame} />,
});

// 2 · Pestaña en Mesas: «Salón | Caja», same page, no new menu entry.
function Tabs({ caja, body }: { caja: Caja; body: ReactNode }) {
  const [tab, setTab] = useState<"salon" | "caja">("salon");
  return (
    <>
      <div className="n-filter k-tabs" role="group" aria-label="Vista de Mesas">
        <button aria-pressed={tab === "salon"} onClick={() => setTab("salon")}>
          Salón
        </button>
        <button aria-pressed={tab === "caja"} onClick={() => setTab("caja")}>
          Caja
          {caja.register && caja.partial && (
            <span className="k-chip-dot" aria-label="Total parcial" />
          )}
        </button>
      </div>
      {tab === "salon" ? (
        body
      ) : (
        <section className="n-section" aria-labelledby="caja-h">
          <header className="n-section-head">
            <h2 id="caja-h">Caja</h2>
            <span className="n-count">{state(caja)}</span>
          </header>
          <CajaBody caja={caja} />
        </section>
      )}
    </>
  );
}
const pestana = (caja: Caja): Slots => ({
  mesasWrap: (body) => <Tabs caja={caja} body={body} />,
});

// 3 · Panel de Inicio: the right column's idle state. Tapping a table replaces it with its cuenta.
const panel = (caja: Caja): Slots => ({
  idle: (
    <section className="k-card" aria-label="Caja">
      <p className="n-eyebrow">Caja · {state(caja).toLowerCase()}</p>
      <CajaBody caja={caja} compact narrow />
    </section>
  ),
});

export const variants: {
  name: string;
  home: Area;
  slots: (caja: Caja, frame: Frame) => Slots;
}[] = [
  { name: "Barra del turno", home: "mesas", slots: barra },
  { name: "Pestaña", home: "mesas", slots: pestana },
  { name: "Panel", home: "inicio", slots: panel },
];
