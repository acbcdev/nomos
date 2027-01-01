import type { CSSProperties, ReactNode } from "react";
import type { HomeProps } from "./shell";
import { Estado } from "./table-views";
import { GestionSummary } from "./gestion";
import { Receipt } from "./cobro";
import {
  Alerts,
  ByMethod,
  DirectComposer,
  Encargos,
  NewDirect,
  SoldList,
  TicketDetail,
  TurnLine,
} from "./salon-ui";

const rise = (i: number) => ({ "--i": i }) as CSSProperties;

// Shared: plan (Estado) left, ticket or direct composer fixed right, direct tickets under the plan.
export function PanelHome({
  frame,
  salon,
  idle,
  below,
  side,
  head,
}: HomeProps & { below?: ReactNode; side?: ReactNode; head?: ReactNode }) {
  const ticket = salon.selected;
  return (
    <div className="h-panel">
      <header className="n-head h-head h-rise" style={rise(0)}>
        <p className="n-eyebrow">Jueves 10 de diciembre · Turno de la mañana</p>
        <h1>Salón</h1>
        <TurnLine salon={salon} />
        <ByMethod salon={salon} />
        {head}
      </header>
      <div className="h-split">
        <section className="n-section h-plan h-rise" style={rise(1)} aria-labelledby="panel-map">
          <header className="n-section-head">
            <h2 id="panel-map">Mesas</h2>
            <NewDirect salon={salon} />
          </header>
          <Estado salon={salon} />
        </section>
        <aside className="h-side h-rise" style={rise(2)} aria-label="Ticket o cuenta">
          {salon.draft ? (
            <DirectComposer salon={salon} />
          ) : ticket ? (
            <TicketDetail salon={salon} ticket={ticket} onClose={() => salon.select(null)} />
          ) : salon.receipt ? (
            <Receipt salon={salon} />
          ) : (
            (idle ?? (
              <div className="h-side-empty">
                <p className="n-eyebrow">Nada abierto</p>
                <p>
                  Toca una mesa para ver su cuenta, o usa «Venta directa» para cobrar un ticket al
                  momento.
                </p>
              </div>
            ))
          )}
          <Encargos frame={frame} limit={2} />
          {side}
        </aside>
        <div className="h-below h-rise" style={rise(3)}>
          <SoldList salon={salon} limit={3} />
          {below}
        </div>
      </div>
    </div>
  );
}

// Resumen (chosen): Gestión as one sentence per module, under the direct tickets.
const Resumen = (props: HomeProps) => (
  <PanelHome
    {...props}
    side={<Alerts frame={props.frame} />}
    below={<GestionSummary frame={props.frame} />}
  />
);

export const homes = [{ name: "Resumen", Home: Resumen, Plan: Estado }];
