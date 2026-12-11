import type { ReactNode } from "react";
import { Appearance } from "./Appearance";
import type { FrameProps } from "./chrome";
import { areas, previews } from "./demo";
import { AccountList } from "./turn-ui";

function AreaHeading({ area }: { area: Exclude<FrameProps["area"], "inicio"> }) {
  const current = areas.find(({ id }) => id === area)!;
  return (
    <header className="page-heading">
      <div>
        <p className="micro">{current.group === "servicio" ? "Servicio" : "Gestión"}</p>
        <h1>{current.label}</h1>
        <p className="page-description">{previews[area].description}</p>
      </div>
    </header>
  );
}

type Summary = { heading: string; rows: readonly (readonly string[])[] };

function SummaryPanel({ heading, rows }: Summary) {
  return (
    <section className="panel sample-panel" aria-label={heading}>
      <div className="panel-heading">
        <h2>{heading}</h2>
      </div>
      <dl className="summary-rows">
        {rows.map(([name, value, note]) => (
          <div key={name}>
            <dt>
              <strong>{name}</strong>
              <small>{note}</small>
            </dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function SampleArea({ area }: { area: Exclude<FrameProps["area"], "inicio" | "configuracion"> }) {
  const data = previews[area];
  return (
    <>
      <AreaHeading area={area} />
      {"rows" in data ? (
        <SummaryPanel heading={data.heading} rows={data.rows} />
      ) : (
        <AccountList key={area} initial={area === "mesas" ? "Mesa" : "Mostrador"} />
      )}
    </>
  );
}

export function Workspace({ frame, home }: { frame: FrameProps; home: ReactNode }) {
  return (
    <main id="marco-content" className="workspace" tabIndex={-1}>
      {frame.area === "inicio" ? (
        home
      ) : frame.area === "configuracion" ? (
        <div className="settings">
          <AreaHeading area="configuracion" />
          <div className="settings-layout">
            <Appearance frame={frame} />
            <SummaryPanel
              heading={previews.configuracion.heading}
              rows={previews.configuracion.rows}
            />
          </div>
        </div>
      ) : (
        <SampleArea area={frame.area} />
      )}
      <footer className="demo-footer">
        NOMOS <span aria-hidden="true">/</span> Prototipo · Datos de ejemplo
      </footer>
    </main>
  );
}
