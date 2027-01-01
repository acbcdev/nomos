import { useEffect, type ComponentType, type ReactNode } from "react";
import { AreaPage, Footer, Link, MobileMenu, Nav, Root, type Frame } from "../marco/ui";
import { navAreas, useSalon, type Salon } from "./salon";
import { Encargos, NewDirect, SoldList, TicketDialog, Toast } from "./salon-ui";
import "../marco/shell.css";
import "../marco/editorial.css";

export type HomeProps = { frame: Frame; salon: Salon; idle?: ReactNode };
type Plan = ComponentType<{ salon: Salon }>;

function Wordmark({ frame }: { frame: Frame }) {
  return (
    <Link frame={frame} to="inicio" className="s-wordmark" label="Nomos, Café Laurel · Inicio">
      Nomos<small>Café Laurel</small>
    </Link>
  );
}

function Profile() {
  return (
    <p className="n-profile">
      <span className="n-avatar" aria-hidden="true">
        CG
      </span>
      <span>
        Camila Gómez
        <small>Caja 1</small>
      </span>
    </p>
  );
}

function Status({ frame }: { frame: Frame }) {
  return (
    <div className="n-status-wrap">
      <button className="n-status" popoverTarget="n-status-detail" data-offline={frame.offline}>
        <span className="n-dot" aria-hidden="true" />
        {frame.offline ? "Sin conexión" : "En línea"}
        <span className="n-status-pending">· 2 pendientes</span>
      </button>
      <div id="n-status-detail" className="n-popover" popover="auto">
        <p className="n-popover-title">Camila Gómez · Caja 1</p>
        <p role="status">
          {frame.offline
            ? "Sin conexión. Las operaciones se guardan aquí y se enviarán al volver la red."
            : "Red disponible. Dos operaciones esperan sincronizarse."}
        </p>
        <button className="n-button" onClick={frame.onOffline}>
          {frame.offline ? "Restaurar conexión" : "Simular desconexión"}
        </button>
      </div>
    </div>
  );
}

// Mesas: every sale of the shift, at a table or direct.
function MesasPage({
  salon,
  Plan,
  wrap = (body) => body,
}: {
  salon: Salon;
  Plan: Plan;
  wrap?: (body: ReactNode) => ReactNode;
}) {
  return (
    <div className="n-page">
      <header className="n-head">
        <p className="n-eyebrow">Servicio</p>
        <h1>Mesas</h1>
        <p className="n-lede">Todas las ventas del turno: en mesa y directas.</p>
      </header>
      {wrap(
        <>
          <section className="n-section" aria-labelledby="mesas-map">
            <header className="n-section-head">
              <h2 id="mesas-map">Salón</h2>
              <NewDirect salon={salon} />
            </header>
            <Plan salon={salon} />
            <p className="h-config-hint">
              Las áreas y los tipos de mesa se crean en Configuración.
            </p>
          </section>
          <SoldList salon={salon} />
        </>,
      )}
    </div>
  );
}

function EncargosPage({ frame }: { frame: Frame }) {
  return (
    <div className="n-page">
      <header className="n-head">
        <p className="n-eyebrow">Servicio</p>
        <h1>Encargos</h1>
        <p className="n-lede">
          Pedidos para preparar y entregar otro día. No ocupan mesa ni pasan por la caja del turno
          hasta su entrega.
        </p>
      </header>
      <Encargos frame={frame} />
    </div>
  );
}

export function Shell({
  frame,
  Home,
  Plan,
  Page,
  mount,
  salon: shared,
  nav = navAreas,
  pages,
  mesasWrap,
  above,
  idle,
  top,
}: {
  frame: Frame;
  Home: ComponentType<HomeProps>;
  Plan: Plan;
  // ponytail: lets another prototype (encargos) swap the Encargos page without forking the shell.
  Page?: ComponentType<{ frame: Frame }>;
  mount: number;
  // ponytail: slots for the caja prototype (placement is what it compares); unused elsewhere.
  salon?: Salon;
  nav?: readonly (typeof navAreas)[number][];
  pages?: Record<string, ReactNode>;
  mesasWrap?: (body: ReactNode) => ReactNode;
  above?: ReactNode;
  idle?: ReactNode;
  top?: ReactNode;
}) {
  const own = useSalon();
  const salon = shared ?? own;
  const service = nav.filter(({ group }) => group === "servicio");
  const management = nav.filter(({ group }) => group === "gestion");
  const { select, cancelDraft } = salon;
  useEffect(() => {
    select(null);
    cancelDraft();
  }, [select, cancelDraft, mount, frame.area]);
  return (
    <Root frame={frame} name={frame.palette.id}>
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
          <MobileMenu frame={frame} items={nav} />
          <Wordmark frame={frame} />
          {top}
          <Status frame={frame} />
        </header>
        <main id="main" tabIndex={-1} className="s-main">
          {above}
          {pages?.[frame.area] ? (
            pages[frame.area]
          ) : frame.area === "inicio" ? (
            <Home key={mount} frame={frame} salon={salon} idle={idle} />
          ) : frame.area === "mesas" ? (
            <MesasPage salon={salon} Plan={Plan} wrap={mesasWrap} />
          ) : frame.area === "pedidos" ? (
            Page ? (
              <Page key={mount} frame={frame} />
            ) : (
              <EncargosPage frame={frame} />
            )
          ) : (
            <AreaPage frame={frame} />
          )}
          <Footer />
        </main>
      </div>
      {frame.area !== "inicio" && <TicketDialog salon={salon} />}
      <Toast salon={salon} />
    </Root>
  );
}
