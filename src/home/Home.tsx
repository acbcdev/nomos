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
    <section
      aria-labelledby="home-access"
      className="min-w-0 rounded-[15px] border border-border bg-card mt-3 flex max-w-[620px] items-start gap-2.5 p-3.5"
    >
      <span className="grid size-[34px] flex-none place-items-center rounded-[9px] bg-muted text-accent-ink">
        <Icon size={20} aria-hidden="true" />
      </span>
      <div>
        <h2
          id="home-access"
          className="mb-1.5 font-serif text-[1.375rem] leading-tight font-normal tracking-[-0.01em]"
        >
          {title}
        </h2>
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
    <button
      className="inline-flex min-h-11 w-fit max-w-full items-center gap-1.5 text-[0.8125rem] font-bold text-accent-ink underline-offset-4 hover:underline"
      type="button"
      onClick={onRetry}
    >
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
      <div className="min-w-0 rounded-[15px] border border-border bg-card grid grid-cols-[repeat(auto-fit,minmax(min(100%,194px),1fr))] gap-2 items-start px-2 py-1">
        {notices.map(({ title, description, icon: Icon, links, retry }) => (
          <details key={title} className="group">
            <summary className="grid min-h-11 cursor-pointer list-none grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 rounded-lg p-2 text-[0.8125rem] font-bold hover:bg-muted [&::-webkit-details-marker]:hidden">
              <Icon size={17} aria-hidden="true" className="text-accent-ink" />
              <span>{title}</span>
              <ChevronDown size={16} aria-hidden="true" className="group-open:rotate-180" />
            </summary>
            <div className="pr-2 pb-1.5 pl-8 text-[0.8125rem] text-muted-foreground">
              <p>{description}</p>
              <div className="flex flex-wrap items-center gap-x-3.5">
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
        <p className="text-[0.8125rem] text-muted-foreground wrap-anywhere">
          {online
            ? "Vuelve a intentar para consultar tu espacio de trabajo."
            : "Conéctate para iniciar sesión o configurar el negocio."}
        </p>
        <div className="flex flex-wrap items-center gap-x-3.5">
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
      <p className="text-[0.8125rem] text-muted-foreground wrap-anywhere">
        {data.hasSession
          ? "Registra tu negocio, habilita los módulos y prepara este celular antes de operar."
          : "Inicia sesión para entrar a un negocio existente o crea uno para empezar."}
      </p>
      <div className="flex flex-wrap items-center gap-x-3.5">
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
      <p className="text-[0.8125rem] text-muted-foreground wrap-anywhere">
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
      <p className="text-[0.8125rem] text-muted-foreground wrap-anywhere">
        Selecciona quién va a operar antes de abrir el turno de ventas.
      </p>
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
    <nav
      className="-mt-2 -mb-1.5 flex flex-wrap gap-x-3.5 border-b border-border"
      aria-label="Secciones de Inicio"
    >
      {sections.map(({ id, label, icon: Icon }) => (
        <a
          key={id}
          href={`#${id}`}
          className="inline-flex min-h-11 items-center gap-1.5 text-[0.8125rem] font-bold text-accent-ink underline-offset-4 hover:underline"
        >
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
    <div className="grid gap-6 pt-3">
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
      device={data?.device}
      pending={business ? { count: pending, scope: "negocio" } : undefined}
    >
      <main
        className="mx-auto w-full max-w-[1080px] px-[clamp(12px,4vw,50px)] pb-14"
        id="home-content"
        tabIndex={-1}
      >
        <header className="flex min-h-16 flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-border py-3">
          <h1 className="font-serif text-4xl font-normal tracking-[-0.02em]">Inicio</h1>
          <div className="text-xs text-muted-foreground">
            <p>{date}</p>
            {data?.device && (
              <p className="flex items-center gap-1.5 wrap-anywhere">
                <Smartphone size={15} aria-hidden="true" /> {data.device}
                {data.operatorReady && data.operator ? ` · ${data.operator}` : ""}
              </p>
            )}
          </div>
        </header>
        {!ready ? (
          <p className="mt-3 text-muted-foreground" role="status">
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
