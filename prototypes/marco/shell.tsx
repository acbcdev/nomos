import type { ReactNode } from "react";
import { management, money, openTotal, service } from "./demo";
import { AreaPage, Footer, Link, MobileMenu, Nav, Profile, Root, Status, type Frame } from "./ui";
import "./shell.css";
import "./editorial.css";

function Wordmark({ frame }: { frame: Frame }) {
  return (
    <Link frame={frame} to="inicio" className="s-wordmark" label="Nomos, Café Laurel · Inicio">
      Nomos<small>Café Laurel</small>
    </Link>
  );
}

// The sidebar is fixed across variants; only `home` changes.
export function Shell({ frame, name, home }: { frame: Frame; name: string; home: ReactNode }) {
  return (
    <Root frame={frame} name={name}>
      <aside className="s-side">
        <Wordmark frame={frame} />
        <p className="s-group">Servicio</p>
        <Nav frame={frame} items={service} label="Servicio" />
        <p className="s-group">Gestión</p>
        <Nav frame={frame} items={management} label="Gestión" />
        <Profile />
      </aside>
      <div className="s-body">
        <header className="s-top">
          <MobileMenu frame={frame} />
          <Wordmark frame={frame} />
          <Status frame={frame} />
        </header>
        <main id="main" tabIndex={-1} className="s-main">
          {frame.area === "inicio" ? home : <AreaPage frame={frame} />}
          <Footer />
        </main>
      </div>
    </Root>
  );
}

export function TurnSummary() {
  return (
    <p className="e-summary">
      La caja está abierta desde las 8:02. Hay <b>2 de 8 mesas</b> ocupadas y <b>4 cuentas</b>{" "}
      abiertas por <b className="n-amount">{money(openTotal)}</b>.
    </p>
  );
}
