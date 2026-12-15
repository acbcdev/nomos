import type { ReactNode } from "react";
import type { Area } from "../marco/demo";
import type { Frame } from "../marco/ui";
import { CajaBody } from "./parts";
import type { Caja } from "./caja";

// Panel (chosen): Caja is the idle state of Inicio's right column. Tapping a table replaces it with
// that cuenta. Without «Abrir y preparar caja» or «Cobrar en efectivo» the card isn't rendered and
// the column keeps its original «Nada abierto». Other placements: ronda-2/ and ronda-3/.
export type Slots = { idle?: ReactNode; top?: ReactNode };

const state = (caja: Caja) =>
  caja.register
    ? `abierta desde las ${caja.register.openedAt}`
    : caja.closed
      ? "cerrada"
      : "por abrir";

const panel = (caja: Caja): Slots => ({
  idle: caja.canSee ? (
    <section className="k-card" aria-label="Caja">
      <p className="n-eyebrow">Caja · {state(caja)}</p>
      <CajaBody caja={caja} compact narrow />
    </section>
  ) : undefined,
});

export const variants: {
  name: string;
  home: Area;
  slots: (caja: Caja, frame: Frame) => Slots;
}[] = [{ name: "Panel", home: "inicio", slots: panel }];
