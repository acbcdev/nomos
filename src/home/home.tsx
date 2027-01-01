import { useState } from "react";
import { BusinessFrame } from "@/business/business-frame";
import { Lede, PageHead } from "@/business/page";
import { MissingBusiness } from "./home-access-panels";
import { HomeFirstUse } from "./home-first-use";
import { cashLabel, time, type HomeBusiness, type HomeView } from "./home-view";
import { HomeWorkspace } from "./home-workspace";
import { useHome } from "./use-home";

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
            <HomeWorkspace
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
