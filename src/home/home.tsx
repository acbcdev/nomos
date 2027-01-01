import { useEffect, useState, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { BusinessFrame } from "@/business/business-frame";
import { Lede, PageHead, Section, State } from "@/business/page";
import {
  cashLabel,
  homeDeviceId,
  readHome,
  time,
  type HomeBusiness,
  type HomeData,
} from "./read-home";
import { GestionPanel, HomeLink, link, MesasPlan, muted, TurnoPanel } from "./home-panels";
import { HomeDirectSale } from "./home-direct-sale";
import { HomeFirstUse } from "./home-first-use";
import { HomeUpcomingOrders } from "./home-upcoming-orders";
import { HomeDirectSales } from "./home-direct-sales";
import { ReviewHoldBanner, ReviewSheet } from "./home-reviews";
import { reviewKindLabel, type HomeReviewCase } from "./home-review-cases";
import { useOnline } from "@/lib/use-online";

function AccessPanel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section
      aria-labelledby="home-access"
      className="mt-3 max-w-[620px] rounded-lg border border-border bg-card p-5"
    >
      <h2
        id="home-access"
        className="mb-1.5 font-serif text-[1.375rem] leading-tight font-normal tracking-[-0.01em]"
      >
        {title}
      </h2>
      {children}
    </section>
  );
}

type Notice = {
  title: string;
  description: string;
  tone: "warn" | "info";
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
      tone: "warn",
    });
  if (data.reviewCount && !data.reviewCases?.length)
    notices.push({
      title: `${data.reviewCount} ${data.reviewCount === 1 ? "operación por revisar" : "operaciones por revisar"}`,
      description: "Consulta los casos que requieren revisión en Ventas.",
      tone: "warn",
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
      tone: "info",
      links: pending,
    });
  if (data.failed)
    notices.push({
      title: "No se pudieron actualizar algunos datos",
      description: "Los paneles muestran la información disponible.",
      tone: "warn",
      retry: online,
    });
  return notices;
}

function Retry({ onRetry }: { onRetry: () => void }) {
  return (
    <button className={link} type="button" onClick={onRetry}>
      Reintentar
    </button>
  );
}

function Attention({
  notices,
  reviewCases,
  openReviewId,
  onOpenReview,
  onRetry,
}: {
  notices: Notice[];
  reviewCases: HomeReviewCase[];
  openReviewId: string | null;
  onOpenReview: (id: string) => void;
  onRetry: () => void;
}) {
  const [showAllCases, setShowAllCases] = useState(false);
  const shownCases = showAllCases ? reviewCases : reviewCases.slice(0, 4);
  const totalCount = notices.length + reviewCases.length;

  return (
    <Section
      id="home-attention"
      title="Por atender"
      count={`${totalCount} ${totalCount === 1 ? "aviso" : "avisos"}`}
    >
      <ul>
        {shownCases.map((item) => {
          const active = openReviewId === item.id;
          return (
            <li key={item.id} className="border-t border-border">
              <button
                type="button"
                aria-pressed={active}
                onClick={() => onOpenReview(item.id)}
                className={`flex min-h-11 w-full items-center justify-between gap-2 py-2.5 text-left transition-colors ${
                  active
                    ? "rounded-md bg-primary/30 px-2 -mx-2"
                    : "hover:bg-muted/45 hover:px-2 hover:-mx-2 hover:rounded-md"
                }`}
              >
                <span className="min-w-0">
                  <State
                    tone={item.blocks ? "warn" : "info"}
                    className="font-medium [&>span:last-child]:text-foreground"
                  >
                    {reviewKindLabel[item.kind]}
                  </State>
                  <span className="mt-0.5 block pl-3 text-[0.75rem] text-muted-foreground wrap-anywhere">
                    {item.title}
                    {item.blocks ? " · bloquea el cierre" : ""}
                  </span>
                </span>
                <ChevronRight
                  size={16}
                  strokeWidth={1.6}
                  className="shrink-0 text-faint"
                  aria-hidden="true"
                />
              </button>
            </li>
          );
        })}
        {reviewCases.length > 4 && (
          <li className="border-t border-border py-1.5">
            <button
              type="button"
              onClick={() => setShowAllCases((current) => !current)}
              className="text-[0.8125rem] font-semibold underline decoration-border underline-offset-[3px] hover:decoration-foreground"
            >
              {showAllCases ? "Ver menos" : `Ver los ${reviewCases.length}`}
            </button>
          </li>
        )}
        {notices.map(({ title, description, tone, links, retry }) => (
          <li key={title} className="border-t border-border">
            <details className="group">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 py-2 [&::-webkit-details-marker]:hidden">
                <State tone={tone} className="font-medium [&>span:last-child]:text-foreground">
                  {title}
                </State>
                <span
                  aria-hidden="true"
                  className="text-faint transition-transform group-open:rotate-90"
                >
                  ›
                </span>
              </summary>
              <div className="pb-2 pl-3.5 text-[0.8125rem] text-muted-foreground">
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
          </li>
        ))}
      </ul>
    </Section>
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
        title={online ? "No pudimos cargar el inicio" : "Sin conexión y sin negocio guardado"}
      >
        <p className={muted}>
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
    <AccessPanel title={data.hasSession ? "Configura tu negocio" : "Conecta tu negocio"}>
      <p className={muted}>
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
      title={
        business.enabled_modules.length ? "No tienes módulos disponibles" : "No hay módulos activos"
      }
    >
      <p className={muted}>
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
    <AccessPanel title="Prepara este celular">
      <p className={muted}>Selecciona quién va a operar antes de abrir el turno de ventas.</p>
      <HomeLink primary href="/configuracion#dispositivos">
        Preparar el celular o entrar con PIN
      </HomeLink>
    </AccessPanel>
  );
}

// One sentence for the shift, built only from what the device actually knows.
function TurnoLede({ data, business }: { data: HomeData; business: HomeBusiness }) {
  const occupied = data.tables?.filter(({ status }) => status === "occupied").length ?? 0;
  const count = data.accounts?.length;
  return (
    <Lede>
      {data.cashStatus === "open" && data.openedAt
        ? `Caja abierta desde las ${time(data.openedAt, business)}.`
        : `${cashLabel(data.cashStatus)}.`}
      {data.tables?.length ? (
        <>
          {" "}
          <b>
            {occupied} de {data.tables.length} mesas
          </b>{" "}
          ocupadas
          {count ? "," : "."}
        </>
      ) : null}
      {count ? (
        <>
          {" "}
          <b>
            {count} {count === 1 ? "cuenta abierta" : "cuentas abiertas"}
          </b>
          .
        </>
      ) : null}
    </Lede>
  );
}

function Workspace({
  data,
  business,
  online,
  onRetry,
}: {
  data: HomeData;
  business: HomeBusiness;
  online: boolean;
  onRetry: () => void;
}) {
  const [selected, setSelected] = useState<string>();
  const [openReviewId, setOpenReviewId] = useState<string | null>(null);
  const [directSaleOpen, setDirectSaleOpen] = useState(false);
  const [panelToast, setPanelToast] = useState<string | null>(null);
  const sales = data.operatorReady && data.links.some(({ key }) => key === "pedidos");
  const canDirectSale = Boolean(
    sales &&
    data.cashStatus === "open" &&
    data.permissions?.["orders.write"] &&
    data.permissions?.["cash.collect"] &&
    data.collectDirectSale,
  );
  const mesas = data.links.find(({ key }) => key === "mesas");
  const reviewCases = data.reviewCases ?? [];
  const notices = getHomeNotices(data, online);
  const available = data.links.some(({ key }) => key !== "configuracion");
  const accounts = data.accounts ?? undefined;
  const account =
    selected === "" ? undefined : (accounts?.find(({ id }) => id === selected) ?? accounts?.[0]);
  const openReview = openReviewId
    ? (reviewCases.find((item) => item.id === openReviewId) ?? null)
    : null;
  const toggleSelect = (id: string) => {
    setOpenReviewId(null);
    setDirectSaleOpen(false);
    setSelected((current) => {
      const activeId = current === undefined ? accounts?.[0]?.id : current;
      return activeId === id && data.cashSummary ? "" : id;
    });
  };
  const openReviewCase = (id: string) => {
    setSelected("");
    setDirectSaleOpen(false);
    setOpenReviewId((current) => (current === id ? null : id));
  };
  const openFirstReview = () => {
    const target = reviewCases.find((item) => item.blocks) ?? reviewCases[0];
    if (!target) return;
    setSelected("");
    setDirectSaleOpen(false);
    setOpenReviewId(target.id);
  };
  const [now] = useState(() => new Date());
  const side = sales || data.orders || notices.length > 0 || reviewCases.length > 0;
  return (
    <>
      {!available && <NoModules data={data} business={business} />}
      {available && !data.operatorReady && <PrepareDevice />}
      <div
        className={`grid gap-x-12 ${side ? "min-[1024px]:grid-cols-[minmax(0,1fr)_22rem]" : ""}`}
      >
        {mesas && (
          <div className="mb-12">
            <MesasPlan
              tables={data.tables}
              accounts={data.accounts}
              cachedItems={data.cachedItems}
              business={business}
              selectedId={openReview ? undefined : account?.id}
              onSelect={toggleSelect}
              href={mesas.href}
              cached={data.cached}
            />
          </div>
        )}
        {side && (
          <aside className="mb-12 grid min-w-0 content-start gap-10 min-[1024px]:sticky min-[1024px]:top-24 min-[1024px]:col-start-2 min-[1024px]:row-span-2 min-[1024px]:row-start-1 min-[1024px]:self-start">
            {openReview ? (
              <ReviewSheet
                key={openReview.id}
                reviewCase={openReview}
                index={reviewCases.indexOf(openReview)}
                total={reviewCases.length}
                permissions={data.permissions}
                online={online}
                onClose={() => setOpenReviewId(null)}
                onSubmit={async (choiceId, values, reason) => {
                  if (!data.resolveReview) {
                    return { ok: false, error: "Sin conexión para guardar la revisión." };
                  }
                  const result = await data.resolveReview(openReview, choiceId, values, reason);
                  if (result.ok) {
                    const idx = reviewCases.indexOf(openReview);
                    const nextCase = reviewCases[idx + 1] ?? reviewCases[idx - 1] ?? null;
                    setOpenReviewId(nextCase?.id ?? null);
                    setPanelToast(result.message);
                    onRetry();
                  }
                  return result;
                }}
              />
            ) : directSaleOpen && data.collectDirectSale ? (
              <HomeDirectSale
                business={business}
                products={data.products}
                online={online}
                payment={data.payment}
                onClose={() => setDirectSaleOpen(false)}
                onCollect={async (input) => {
                  const result = await data.collectDirectSale!(input);
                  if (result.ok) {
                    setDirectSaleOpen(false);
                    setPanelToast(result.message);
                    onRetry();
                  }
                  return result;
                }}
              />
            ) : sales ? (
              <TurnoPanel
                data={data}
                business={business}
                accounts={accounts}
                account={account}
                online={online}
                onSelect={toggleSelect}
                onReview={reviewCases.length > 0 ? openFirstReview : undefined}
                onDirectSale={canDirectSale ? () => setDirectSaleOpen(true) : undefined}
                onRefresh={onRetry}
              />
            ) : reviewCases.length > 0 ? (
              <section
                aria-label="Casos por revisar"
                className="min-w-0 rounded-lg border border-border bg-card p-5"
              >
                <ReviewHoldBanner cases={reviewCases} onReview={openFirstReview} />
              </section>
            ) : null}
            {panelToast && (
              <p
                role="status"
                className="rounded-lg border border-border bg-card px-4 py-2.5 text-[0.8125rem] text-foreground"
              >
                {panelToast}
              </p>
            )}
            {data.orders && (
              <HomeUpcomingOrders orders={data.orders} business={business} now={now} />
            )}
            {(notices.length > 0 || reviewCases.length > 0) && (
              <Attention
                notices={notices}
                reviewCases={reviewCases}
                openReviewId={openReview?.id ?? null}
                onOpenReview={openReviewCase}
                onRetry={onRetry}
              />
            )}
          </aside>
        )}
        <div className="min-w-0">
          {data.directSales?.length ? (
            <div className="mb-12">
              <HomeDirectSales tickets={data.directSales} business={business} />
            </div>
          ) : null}
          <GestionPanel data={data} business={business} />
        </div>
      </div>
    </>
  );
}

function HomeContent({
  data,
  deviceId,
  online,
  onRetry,
}: {
  data: HomeData;
  deviceId: string;
  online: boolean;
  onRetry: () => void;
}) {
  const business = data.business;
  if (!business) return <MissingBusiness data={data} online={online} onRetry={onRetry} />;
  if (data.firstUse)
    return (
      <HomeFirstUse
        client={data.firstUse.client}
        business={business}
        products={data.products}
        cashOpen={data.cashStatus === "open"}
        tableCount={data.tables?.length ?? null}
        actorId={data.firstUse.actorId}
        deviceId={deviceId}
        online={online}
        onRefresh={onRetry}
        onCollect={data.collectDirectSale ?? undefined}
        payment={data.payment}
      />
    );
  return <Workspace data={data} business={business} online={online} onRetry={onRetry} />;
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
  // A refresh keeps the current screen, so what is half written on it is not lost.
  const ready = result !== undefined;
  const business = data?.business ?? null;
  const date = new Intl.DateTimeFormat(business?.locale ?? "es-CO", {
    dateStyle: "full",
    timeZone: business?.time_zone,
  }).format(today);
  const pending = data ? Object.values(data.pending).reduce((total, count) => total + count, 0) : 0;
  const summary =
    data?.business && data.operatorReady && data.links.some((l) => l.key === "pedidos");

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
        className="mx-auto w-full max-w-[76rem] px-[clamp(20px,4vw,40px)] pt-4 pb-14 outline-none min-[860px]:pt-8"
        id="home-content"
        tabIndex={-1}
      >
        <PageHead
          eyebrow={<span className="inline-block first-letter:uppercase">{date}</span>}
          title="Inicio"
        >
          {ready && data && summary && data.business && !data.firstUse && (
            <TurnoLede data={data} business={data.business} />
          )}
        </PageHead>
        {!ready ? (
          <p className="text-muted-foreground" role="status">
            Cargando tu espacio de trabajo…
          </p>
        ) : data ? (
          <HomeContent data={data} deviceId={deviceId} online={online} onRetry={retry} />
        ) : (
          <AccessPanel title="No pudimos cargar el inicio">
            <Retry onRetry={retry} />
          </AccessPanel>
        )}
      </main>
    </BusinessFrame>
  );
}
