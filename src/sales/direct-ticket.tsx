import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ChargeDialog } from "./charge-dialog";
import { draftCount, draftTotal, moneyOf } from "./drafts";
import { panel, PanelHead } from "./panel";
import { ProductMenu } from "./product-menu";
import type { SalesContext } from "./sales-model";
import type { ItemDraft } from "./sale-lines";
import type { SalesState } from "./use-sales";

/** A sale charged on the spot: choose, charge, done. Nothing is saved until it is charged. */
export function DirectTicket({
  sales,
  ctx,
  draft,
  onDraft,
  onClose,
}: {
  sales: SalesState;
  ctx: SalesContext;
  draft: ItemDraft[];
  onDraft: (draft: ItemDraft[]) => void;
  onClose?: () => void;
}) {
  const [charging, setCharging] = useState(false);
  const total = draftTotal(draft, ctx);
  const count = draftCount(draft);
  return (
    <div className={panel}>
      <PanelHead title="Venta directa" onClose={onClose} />
      <ProductMenu products={sales.products} draft={draft} onDraft={onDraft} ctx={ctx} />
      <Button
        className="sticky bottom-3 z-1 min-h-12 flex-none min-[900px]:static"
        disabled={ctx.working || !total}
        onClick={() => setCharging(true)}
      >
        {total ? `Cobrar ${count} · ${moneyOf(ctx)(total)}` : "Toca los productos para cobrar"}
      </Button>
      {charging && total && (
        <ChargeDialog
          ctx={ctx}
          title="Cobrar venta directa"
          total={total}
          exact={ctx.business.cash_entry_mode === "exact"}
          payment={sales.payment}
          onClose={() => setCharging(false)}
          onPay={async (received, via) => {
            const done = await sales.sellDirect(draft, received, via);
            if (done) onDraft([]);
            return done;
          }}
        />
      )}
    </div>
  );
}
