import { useState } from "react";
import type { HomeActions } from "./home-actions";
import { NoModules } from "./home-access-panels";
import { HomeAttention } from "./home-attention";
import { HomeDirectSale } from "./home-direct-sale";
import { HomeDirectSales } from "./home-direct-sales";
import { getHomeNotices } from "./home-notices";
import { GestionPanel, MesasPlan, TurnoPanel } from "./home-panels";
import { ReviewHoldBanner, ReviewSheet } from "./home-reviews";
import { HomeUpcomingOrders } from "./home-upcoming-orders";
import { noTablesKey, type HomeBusiness, type HomeView } from "./home-view";

/** Inicio of a business already operating: its tables, the shift and what needs attention. */
export function HomeWorkspace({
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
  const [declinedTables] = useState(() => localStorage.getItem(noTablesKey(business.id)) === "1");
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
        className={`grid gap-x-12 ${side ? "min-[1024px]:grid-cols-[minmax(0,1fr)_22rem] min-[1024px]:grid-rows-[auto_1fr]" : ""}`}
      >
        {mesas && data.tables && (data.tables.length > 0 || !declinedTables) && (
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
              <HomeAttention
                notices={notices}
                reviewCases={reviewCases}
                openReviewId={openReview?.id ?? null}
                onOpenReview={openReviewCase}
              />
            )}
          </aside>
        )}
        <div className="min-w-0">
          {data.directSales.length || canDirectSale ? (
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
