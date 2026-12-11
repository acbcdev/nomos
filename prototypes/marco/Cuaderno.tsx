import { Shell, TurnSummary } from "./Shell";
import { Accounts, Alerts, GoTables, type Frame } from "./ui";
import "./cuaderno.css";
import "./palettes.css";

export function Cuaderno({ frame }: { frame: Frame }) {
  return (
    <Shell
      frame={frame}
      name={frame.palette.id}
      home={
        <>
          <header className="n-head c-head">
            <p className="n-eyebrow">Jueves 10 de diciembre</p>
            <h1>Turno de la mañana</h1>
            <TurnSummary />
            <GoTables frame={frame} />
          </header>
          <Accounts title="Cuentas abiertas" showFilters />
          <Alerts frame={frame} />
        </>
      }
    />
  );
}
