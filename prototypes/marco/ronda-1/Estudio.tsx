import type { ReactNode } from "react";
import { Armchair, Banknote, Clock3, ShoppingBag } from "lucide-react";
import { Brand, NavLinks, OpenArea, Profile, type FrameProps } from "./chrome";
import { areas } from "./demo";
import { Frame } from "./Frame";

const service = areas.filter(({ group }) => group === "servicio");
const management = areas.filter(({ group, id }) => group === "gestion" && id !== "configuracion");
const settings = areas.filter(({ id }) => id === "configuracion");

export function Estudio({ frame, children }: { frame: FrameProps; children: ReactNode }) {
  return (
    <Frame frame={frame} home={children}>
      <Brand frame={frame} />
      <div className="estudio-menu">
        <p className="micro">Servicio</p>
        <NavLinks frame={frame} filter={service} label="Servicio" />
        <p className="micro">Gestión</p>
        <NavLinks frame={frame} filter={management} label="Gestión" />
      </div>
      <div className="estudio-sidebar-foot">
        <NavLinks frame={frame} filter={settings} label="Preferencias" />
        <Profile />
      </div>
    </Frame>
  );
}

export function TurnHeading({ frame }: { frame: FrameProps }) {
  return (
    <header className="page-heading studio-heading">
      <div>
        <p className="studio-date">
          <span className="folio" aria-hidden="true">
            01
          </span>
          <Clock3 size={14} aria-hidden="true" /> Jue, 10 de diciembre{" "}
          <span aria-hidden="true">·</span> Turno de la mañana
        </p>
        <h1>Operación de hoy</h1>
      </div>
      <OpenArea frame={frame} to="mesas" primary>
        Ir a mesas
      </OpenArea>
    </header>
  );
}

export function TurnStats() {
  return (
    <section className="studio-stats" aria-label="Resumen del turno">
      <dl>
        <div>
          <dt>
            <Banknote size={16} aria-hidden="true" /> Caja
          </dt>
          <dd>
            Abierta <small>desde las 8:02</small>
          </dd>
        </div>
        <div>
          <dt>
            <Armchair size={16} aria-hidden="true" /> Mesas ocupadas
          </dt>
          <dd>
            2 <small>de 8</small>
          </dd>
        </div>
        <div>
          <dt>
            <ShoppingBag size={16} aria-hidden="true" /> Cuentas abiertas
          </dt>
          <dd>
            4 <small>en este turno</small>
          </dd>
        </div>
      </dl>
    </section>
  );
}
