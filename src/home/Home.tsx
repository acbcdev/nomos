import { useEffect, useState, type ReactNode } from "react";
import {
  BookOpenText,
  Boxes,
  ChevronDown,
  ClipboardCheck,
  CloudOff,
  CloudUpload,
  RefreshCw,
  ShieldAlert,
  ShoppingBag,
  Smartphone,
  Store,
} from "lucide-react";
import { BusinessFrame } from "@/business/BusinessFrame";
import {
  homeDeviceId,
  operationLinks,
  readHome,
  type HomeBusiness,
  type HomeData,
} from "./home-data";
import { HomeLink, HomeSection, NotesPanel, OperationsPanel, SalesPanel } from "./HomePanels";
import { useOnline } from "@/lib/use-online";
import "./home.css";

function AccessPanel({
  icon: Icon,
  title,
  children,
}: {
  icon: typeof Store;
  title: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby="home-access" className="home-panel home-access">
      <span className="home-glyph">
        <Icon size={20} aria-hidden="true" />
      </span>
      <div>
        <h2 id="home-access">{title}</h2>
        {children}
      </div>
    </section>
  );
}

type Notice = {
  title: string;
  description: string;
  icon: typeof Store;
  links?: { label: string; href: string }[];
  retry?: boolean;
};

function getHomeNotices(data: HomeData, online: boolean) {
  const notices: Notice[] = [];
  if (!online)
    notices.push({
      title: "Sin conexión",
      description:
        "Los datos guardados en este celular pueden no reflejar los últimos cambios del negocio.",
      icon: CloudOff,
    });
  if (data.reviewCount)
    notices.push({
      title: `${data.reviewCount} ${data.reviewCount === 1 ? "operación por revisar" : "operaciones por revisar"}`,
      description: "Consulta los casos que requieren revisión en Ventas.",
      icon: ClipboardCheck,
      links: [{ label: "Revisar en Ventas", href: "/ventas" }],
    });
  const pending = data.links.flatMap(({ key, label, href }) => {
    const count =
      key === "pedidos" || key === "gastos" || key === "inventario" ? data.pending[key] : 0;
    return count
      ? [{ count, label: `${key === "pedidos" ? "Ventas" : label} · ${count}`, href }]
      : [];
  });
  const count = pending.reduce((total, item) => total + item.count, 0);
  if (count)
    notices.push({
      title: `${count} ${count === 1 ? "operación pendiente" : "operaciones pendientes"}`,
      description:
        "Siguen guardadas en este celular. Consulta su estado en el módulo donde se registraron.",
      icon: CloudUpload,
      links: pending,
    });
  if (data.failed)
    notices.push({
      title: "No se pudieron actualizar algunos datos",
      description: "Los paneles muestran la información disponible.",
      icon: ShieldAlert,
      retry: online,
    });
  return notices;
}

function Retry({ onRetry }: { onRetry: () => void }) {
  return (
    <button className="home-link" type="button" onClick={onRetry}>
      <RefreshCw size={16} aria-hidden="true" /> Reintentar
    </button>
  );
}

function Attention({ notices, onRetry }: { notices: Notice[]; onRetry: () => void }) {
  return (
    <HomeSection
      title="Por atender"
      id="home-attention"
      detail={`${notices.length} ${notices.length === 1 ? "aviso" : "avisos"}`}
    >
      <div className="home-panel home-queue">
        {notices.map(({ title, description, icon: Icon, links, retry }) => (
          <details key={title}>
            <summary>
              <Icon size={17} aria-hidden="true" />
              <span>{title}</span>
              <ChevronDown size={16} aria-hidden="true" />
            </summary>
            <div className="home-notice-copy">
              <p>{description}</p>
              <div className="home-inline-actions">
                {links?.map(({ label, href }) => (
                  <HomeLink key={href} href={href}>
                    {label}
                  </HomeLink>
                ))}
                {retry && <Retry onRetry={onRetry} />}
              </div>
            </div>
          </details>
        ))}
      </div>
    </HomeSection>
  );
}

function MissingBusiness({
  data,
  online,
  onRetry,
}: {
  data: HomeData;
  online: boolean;
  onRetry: () => void;
}) {
  if (data.failed || !online)
    return (
      <AccessPanel
        icon={CloudOff}
        title={online ? "No pudimos cargar el inicio" : "Sin conexión y sin negocio guardado"}
      >
        <p className="home-muted">
          {online
            ? "Vuelve a intentar para consultar tu espacio de trabajo."
            : "Conéctate para iniciar sesión o configurar el negocio."}
        </p>
        <div className="home-inline-actions">
          {online && <Retry onRetry={onRetry} />}
          <HomeLink href="/configuracion">Ir a Configuración</HomeLink>
        </div>
      </AccessPanel>
    );
  return (
    <AccessPanel
      icon={Store}
      title={data.hasSession ? "Configura tu negocio" : "Conecta tu negocio"}
    >
      <p className="home-muted">
        {data.hasSession
          ? "Registra tu negocio, habilita los módulos y prepara este celular antes de operar."
          : "Inicia sesión para entrar a un negocio existente o crea uno para empezar."}
      </p>
      <div className="home-inline-actions">
        <HomeLink primary href="/configuracion">
          {data.hasSession ? "Configurar negocio" : "Iniciar sesión o crear un negocio"}
        </HomeLink>
      </div>
    </AccessPanel>
  );
}

function NoModules({ data, business }: { data: HomeData; business: HomeBusiness }) {
  const canConfigure = data.permissions?.["business.configure"];
  return (
    <AccessPanel
      icon={ShieldAlert}
      title={
        business.enabled_modules.length ? "No tienes módulos disponibles" : "No hay módulos activos"
      }
    >
      <p className="home-muted">
        {canConfigure
          ? "Habilita los módulos que necesita el negocio desde Configuración."
          : "Pide a quien administra el negocio que revise los módulos y tus permisos."}
      </p>
      {canConfigure && (
        <HomeLink primary href="/configuracion#business-settings">
          Abrir configuración
        </HomeLink>
      )}
      {!data.operatorReady && !canConfigure && (
        <HomeLink href="/configuracion#dispositivos">Preparar este celular</HomeLink>
      )}
    </AccessPanel>
  );
}

function PrepareDevice() {
  return (
    <AccessPanel icon={Smartphone} title="Prepara este celular">
      <p className="home-muted">Selecciona quién va a operar antes de abrir el turno de ventas.</p>
      <HomeLink primary href="/configuracion#dispositivos">
        Preparar el celular o entrar con PIN
      </HomeLink>
    </AccessPanel>
  );
}

function SectionJumps({
  sections,
}: {
  sections: { id: string; label: string; icon: typeof Store }[];
}) {
  if (!sections.length) return null;
  return (
    <nav className="home-section-jumps" aria-label="Secciones de Inicio">
      {sections.map(({ id, label, icon: Icon }) => (
        <a key={id} href={`#${id}`}>
          <Icon size={16} aria-hidden="true" />
          {label}
        </a>
      ))}
    </nav>
  );
}

function HomeContent({
  data,
  online,
  onRetry,
}: {
  data: HomeData;
  online: boolean;
  onRetry: () => void;
}) {
  const business = data.business;
  if (!business) return <MissingBusiness data={data} online={online} onRetry={onRetry} />;

  const sales = data.operatorReady && data.links.some(({ key }) => key === "pedidos");
  const operations = operationLinks(data).length > 0;
  const notes = data.links.some(({ key }) => key === "notas");
  const notices = getHomeNotices(data, online);
  const available = data.links.some(({ key }) => key !== "configuracion");
  const sections = [
    { visible: sales, id: "home-sales", label: "Ventas", icon: ShoppingBag },
    {
      visible: notices.length > 0,
      id: "home-attention",
      label: "Por atender",
      icon: ClipboardCheck,
    },
    { visible: operations, id: "home-operation", label: "Operación", icon: Boxes },
    { visible: notes, id: "home-notes", label: "Notas", icon: BookOpenText },
  ].filter(({ visible }) => visible);
  return (
    <div className="home-sections">
      <SectionJumps sections={sections} />
      {!available && <NoModules data={data} business={business} />}
      {available && !data.operatorReady && <PrepareDevice />}
      {sales && <SalesPanel data={data} business={business} />}
      {notices.length > 0 && <Attention notices={notices} onRetry={onRetry} />}
      {operations && <OperationsPanel data={data} business={business} />}
      {notes && <NotesPanel data={data} />}
    </div>
  );
}

export function Home() {
  const online = useOnline();
  const [deviceId] = useState(homeDeviceId);
  const [revision, setRevision] = useState(0);
  const [today] = useState(() => new Date());
  const request = `${online}:${revision}`;
  const [result, setResult] = useState<{ request: string; data: HomeData | null }>();
  useEffect(() => {
    let alive = true;
    void readHome(deviceId, online).then(
      (data) => {
        if (alive) setResult({ request, data });
      },
      () => {
        if (alive) setResult({ request, data: null });
      },
    );
    return () => {
      alive = false;
    };
  }, [deviceId, online, request]);
  const retry = () => setRevision((count) => count + 1);
  const data = result?.data;
  const ready = result?.request === request;
  const business = data?.business ?? null;
  const date = new Intl.DateTimeFormat(business?.locale ?? "es-CO", {
    dateStyle: "full",
    timeZone: business?.time_zone,
  }).format(today);
  const pending = data ? Object.values(data.pending).reduce((total, count) => total + count, 0) : 0;

  return (
    <BusinessFrame
      business={business}
      permissions={data?.permissions}
      active="inicio"
      contentId="home-content"
      operator={data?.operator}
      pending={business ? { count: pending, scope: "negocio" } : undefined}
    >
      <main className="home-main" id="home-content" tabIndex={-1}>
        <header className="home-page-heading">
          <h1>Inicio</h1>
          <div>
            <p>{date}</p>
            {data?.device && (
              <p className="home-device">
                <Smartphone size={15} aria-hidden="true" /> {data.device}
                {data.operatorReady && data.operator ? ` · ${data.operator}` : ""}
              </p>
            )}
          </div>
        </header>
        {!ready ? (
          <p className="home-loading" role="status">
            Cargando tu espacio de trabajo…
          </p>
        ) : data ? (
          <HomeContent data={data} online={online} onRetry={retry} />
        ) : (
          <AccessPanel icon={ShieldAlert} title="No pudimos cargar el inicio">
            <Retry onRetry={retry} />
          </AccessPanel>
        )}
      </main>
    </BusinessFrame>
  );
}
