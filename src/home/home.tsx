import { useState, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { BusinessFrame } from "@/business/business-frame";
import { Lede, PageHead, Section, State } from "@/business/page";
import { cashLabel, time, type HomeBusiness, type HomeView } from "./home-view";
import type { HomeActions } from "./home-actions";
import { useHome } from "./use-home";
import { GestionPanel, HomeLink, link, MesasPlan, muted, TurnoPanel } from "./home-panels";
import { HomeDirectSale } from "./home-direct-sale";
import { HomeFirstUse } from "./home-first-use";
import { HomeUpcomingOrders } from "./home-upcoming-orders";
import { HomeDirectSales } from "./home-direct-sales";
import { ReviewHoldBanner, ReviewSheet } from "./home-reviews";
import { reviewKindLabel, type HomeReviewCase } from "./home-review-cases";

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
  action?: { label: string; run: () => void };
};

const operationNames: Record<string, string> = {
  account: "Cuenta",
  item: "Producto en una cuenta",
  payment: "Cobro",
  refund: "Reembolso",
  cash: "Caja",
  order: "Encargo",
  expense: "Gasto",
  inventory: "Inventario",
};

function getHomeNotices(
  data: HomeView,
  online: boolean,
  error: string,
  onSync: () => void,
  onDiscard: (id: string) => void,
) {
  const notices: Notice[] = data.rejected.map((operation) => ({
    title: `${operationNames[operation.type.split(".")[0]!] ?? "Operación"} sin registrar`,
    description: `${time(operation.recordedAt, data.business)} · ${operation.error}`,
    tone: "warn",
    action: { label: "Descartar", run: () => onDiscard(operation.id) },
  }));
  if (!online)
    notices.push({
      title: "Sin conexión",
      description:
        "Los datos guardados en este celular pueden no reflejar los últimos cambios del negocio.",
      tone: "warn",
    });
  if (error)
    notices.push({
      title: "No se pudo actualizar",
      description: `Ves lo último guardado en este celular. ${error}`,
      tone: "warn",
      action: online ? { label: "Reintentar", run: onSync } : undefined,
    });
  if (data.pending)
    notices.push({
      title: `${data.pending} ${data.pending === 1 ? "operación pendiente" : "operaciones pendientes"}`,
      description: "Siguen guardadas en este celular hasta sincronizar.",
      tone: "info",
      action: online && !error ? { label: "Sincronizar ahora", run: onSync } : undefined,
    });
  return notices;
}

function Attention({
  notices,
  reviewCases,
  openReviewId,
  onOpenReview,
}: {
  notices: Notice[];
  reviewCases: HomeReviewCase[];
  openReviewId: string | null;
  onOpenReview: (id: string) => void;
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
                  <State tone="warn" className="font-medium [&>span:last-child]:text-foreground">
                    {reviewKindLabel[item.kind]}
                  </State>
                  <span className="mt-0.5 block pl-3 text-[0.75rem] text-muted-foreground wrap-anywhere">
                    {item.title}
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
        {notices.map(({ title, description, tone, action }, index) => (
          <li key={`${index}:${title}`} className="border-t border-border">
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
                {action && (
                  <button className={link} type="button" onClick={action.run}>
                    {action.label}
                  </button>
                )}
              </div>
            </details>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function MissingBusiness({
  entered,
  online,
  onRetry,
}: {
  /** Someone entered on this device, but their business could not be read. */
  entered: boolean;
  online: boolean;
  onRetry: () => void;
}) {
  if (entered || !online)
    return (
      <AccessPanel
        title={online ? "No pudimos cargar el inicio" : "Sin conexión y sin negocio guardado"}
      >
        <p className={muted}>
          {online
            ? "Vuelve a intentar para consultar tu espacio de trabajo."
            : "Conéctate para entrar a tu negocio."}
        </p>
        {online && (
          <button className={link} type="button" onClick={onRetry}>
            Reintentar
          </button>
        )}
      </AccessPanel>
    );
  return (
    <AccessPanel title="Entra a tu negocio">
      <p className={muted}>
        Usa tu correo o tu PIN. Si empiezas ahora, ahí mismo creas el negocio.
      </p>
      <HomeLink primary href="/entrar">
        Entrar
      </HomeLink>
    </AccessPanel>
  );
}

function NoModules({ data, business }: { data: HomeView; business: HomeBusiness }) {
  const canConfigure = data.permissions["businesses.write"];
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
    </AccessPanel>
  );
}

// One sentence for the shift, built only from what the device actually knows.
function TurnoLede({ data, business }: { data: HomeView; business: HomeBusiness }) {
  const occupied = data.tables?.filter(({ state }) => state !== "free").length ?? 0;
  const count = data.accounts.length;
  return (
    <Lede>
      {data.cashStatus === "open" && data.openedAt
        ? // Spanish times may already end in a period («a. m.»).
          `Caja abierta desde las ${time(data.openedAt, business).replace(/\.$/, "")}.`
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
  actions,
  online,
  error,
  onSync,
  onDiscard,
}: {
  data: HomeView;
  business: HomeBusiness;
  actions: HomeActions;
  online: boolean;
  error: string;
  onSync: () => void;
  onDiscard: (id: string) => void;
}) {
  const [selected, setSelected] = useState<string>();
  const [openReviewId, setOpenReviewId] = useState<string | null>(null);
  const [directSaleOpen, setDirectSaleOpen] = useState(false);
  const [panelToast, setPanelToast] = useState<string | null>(null);
  const sales = data.links.some(({ key }) => key === "pedidos");
  const canDirectSale = data.canSell && data.canCharge && data.cashStatus === "open";
  const mesas = data.links.find(({ key }) => key === "mesas");
  const { accounts, reviewCases } = data;
  const notices = getHomeNotices(data, online, error, onSync, onDiscard);
  const available = data.links.some(({ key }) => key !== "configuracion");
  const account =
    selected === "" ? undefined : (accounts.find(({ id }) => id === selected) ?? accounts[0]);
  const openReview = openReviewId
    ? (reviewCases.find((item) => item.id === openReviewId) ?? null)
    : null;
  const toggleSelect = (id: string) => {
    setOpenReviewId(null);
    setDirectSaleOpen(false);
    setSelected((current) => {
      const activeId = current === undefined ? accounts[0]?.id : current;
      return activeId === id && data.cashSummary ? "" : id;
    });
  };
  const openReviewCase = (id: string) => {
    setSelected("");
    setDirectSaleOpen(false);
    setOpenReviewId((current) => (current === id ? null : id));
  };
  const openFirstReview = () => {
    const target = reviewCases[0];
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
      <div
        className={`grid gap-x-12 ${side ? "min-[1024px]:grid-cols-[minmax(0,1fr)_22rem]" : ""}`}
      >
        {mesas && data.tables && (
          <div className="mb-12">
            <MesasPlan
              tables={data.tables}
              business={business}
              selectedId={openReview ? undefined : account?.id}
              onSelect={toggleSelect}
              href={mesas.href}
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
                onClose={() => setOpenReviewId(null)}
                onSubmit={async (choiceId, reason) => {
                  const result = await actions.resolveReview(openReview, choiceId, reason);
                  if (result.ok) {
                    const index = reviewCases.indexOf(openReview);
                    const next = reviewCases[index + 1] ?? reviewCases[index - 1] ?? null;
                    setOpenReviewId(next?.id ?? null);
                    setPanelToast(result.message);
                  }
                  return result;
                }}
              />
            ) : directSaleOpen && canDirectSale ? (
              <HomeDirectSale
                business={business}
                products={data.products}
                online={online}
                payment={data.payment}
                onClose={() => setDirectSaleOpen(false)}
                onCollect={async (input) => {
                  const result = await actions.collectDirectSale(input);
                  if (result.ok) {
                    setDirectSaleOpen(false);
                    setPanelToast(result.message);
                  }
                  return result;
                }}
              />
            ) : sales ? (
              <TurnoPanel
                data={data}
                business={business}
                actions={actions}
                account={account}
                online={online}
                onSelect={toggleSelect}
                onReview={reviewCases.length > 0 ? openFirstReview : undefined}
                onDirectSale={canDirectSale ? () => setDirectSaleOpen(true) : undefined}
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
              />
            )}
          </aside>
        )}
        <div className="min-w-0">
          {data.directSales.length ? (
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

export function Home() {
  const { view, actions, loading, entered, online, error, sync, discard } = useHome();
  const [today] = useState(() => new Date());
  const business = view?.business ?? null;
  const date = new Intl.DateTimeFormat(business?.locale ?? "es-CO", {
    dateStyle: "full",
    timeZone: business?.time_zone,
  }).format(today);
  const sells = view?.links.some(({ key }) => key === "pedidos");

  return (
    <BusinessFrame
      business={business}
      permissions={view?.permissions}
      active="inicio"
      contentId="home-content"
      operator={view?.operator}
      pending={view ? { count: view.pending, scope: "negocio" } : undefined}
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
          {view && sells && !view.firstUse && <TurnoLede data={view} business={view.business} />}
        </PageHead>
        {view && actions ? (
          view.firstUse ? (
            <HomeFirstUse
              actions={actions}
              business={view.business}
              products={view.products}
              cashOpen={view.cashStatus === "open"}
              tableCount={view.tables?.length ?? null}
              online={online}
              payment={view.payment}
            />
          ) : (
            <Workspace
              data={view}
              business={view.business}
              actions={actions}
              online={online}
              error={error}
              onSync={sync}
              onDiscard={discard}
            />
          )
        ) : loading ? (
          <p className="text-muted-foreground" role="status">
            Cargando tu espacio de trabajo…
          </p>
        ) : (
          <MissingBusiness entered={entered} online={online} onRetry={sync} />
        )}
      </main>
    </BusinessFrame>
  );
}
