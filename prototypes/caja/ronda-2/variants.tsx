import { useRef, type ReactNode } from "react";
import { Banknote, X } from "lucide-react";
import { money } from "../../marco/demo";
import { navAreas } from "../../inicio/salon";
import { CajaBody } from "../parts";
import type { Caja } from "../caja";

// What each placement hands to Shell. The ledger inside is the same; only where it sits differs.
export type Slots = {
  nav?: typeof navAreas;
  pages?: Record<string, ReactNode>;
  mesasAfterArchived?: ReactNode;
  top?: ReactNode;
};

const state = (caja: Caja) =>
  caja.register
    ? `Abierta desde las ${caja.register.openedAt}`
    : caja.closed
      ? "Cerrada"
      : "Por abrir";

// 1 · Sección: a block of Mesas, under the plan and the direct sales. No new destination.
function seccion(caja: Caja): Slots {
  return {
    mesasAfterArchived: (
      <section className="n-section k-section" id="caja" aria-labelledby="caja-h">
        <header className="n-section-head">
          <h2 id="caja-h">Caja</h2>
          <span className="n-count">{state(caja)}</span>
        </header>
        <CajaBody caja={caja} compact />
      </section>
    ),
  };
}

// 2 · Página: its own destination under Servicio.
function pagina(caja: Caja): Slots {
  const item = { id: "caja", label: "Caja", icon: Banknote, group: "servicio" };
  const at = navAreas.findIndex(({ id }) => id === "mesas") + 1;
  return {
    nav: [...navAreas.slice(0, at), item, ...navAreas.slice(at)] as unknown as typeof navAreas,
    pages: {
      caja: (
        <div className="n-page k-page">
          <header className="n-head">
            <p className="n-eyebrow">Servicio</p>
            <h1>Caja</h1>
            <p className="n-lede">
              Control del efectivo del turno: apertura con fondo, movimientos y cierre con lo
              contado.
            </p>
          </header>
          <CajaBody caja={caja} />
        </div>
      ),
    },
  };
}

// 3 · Hoja: a chip in the top bar, on every screen; the ledger opens in a side sheet.
function Hoja({ caja }: { caja: Caja }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        className="n-button k-chip"
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
      >
        <Banknote size={16} strokeWidth={1.6} aria-hidden="true" />
        <span className="k-chip-label">Caja</span>
        {caja.register ? (
          <span className="n-amount">{money(caja.expected)}</span>
        ) : (
          <span className="k-chip-label">{caja.closed ? "cerrada" : "por abrir"}</span>
        )}
        {caja.register && caja.partial && (
          <span className="k-chip-dot" data-tone="warn" aria-label="Total parcial" />
        )}
      </button>
      <dialog
        ref={dialog}
        className="k-sheet"
        aria-label="Caja"
        onClick={(event) => event.target === event.currentTarget && dialog.current?.close()}
      >
        <header className="n-dialog-head">
          <div>
            <p className="n-eyebrow">{state(caja)}</p>
            <h2>Caja</h2>
          </div>
          <button className="n-icon" aria-label="Cerrar" onClick={() => dialog.current?.close()}>
            <X size={20} strokeWidth={1.6} aria-hidden="true" />
          </button>
        </header>
        <CajaBody caja={caja} />
      </dialog>
    </>
  );
}
const hoja = (caja: Caja): Slots => ({ top: <Hoja caja={caja} /> });

export const variants = [
  { name: "Sección", slots: seccion },
  { name: "Página", slots: pagina },
  { name: "Hoja", slots: hoja },
] as const;
