import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { amountOf, sum, unitsOf } from "./account-lines";
import { AccountSplit } from "./account-split";
import { foot, row } from "./account-styles";
import { CommitDraft } from "./commit-draft";
import { ProductMenu } from "./product-menu";
import type { Account, Line, SalesContext } from "./sales-model";
import { served, undelivered } from "./table-views";
import type { ItemDraft } from "./sale-lines";
import type { SalesState } from "./use-sales";

export type AccountBodyProps = {
  sales: SalesState;
  ctx: SalesContext;
  account: Account;
  others: Account[];
  draft: ItemDraft[];
  onDraft: (draft: ItemDraft[]) => void;
  openAccount: () => Promise<Account | undefined>;
  money: (value: bigint) => string;
  canOperate: boolean;
  onCharge: () => void;
};

/** The lines of one account, the menu to add more, and its next step. */
export function AccountBody(props: AccountBodyProps) {
  const { sales, ctx, account, draft, money } = props;
  const { items, products, paymentTiming } = sales;
  const { canOperate } = props;
  const [open, setOpen] = useState(false);
  const [splitting, setSplitting] = useState(false);
  const paid = account.status === "paid";
  const tracking = Boolean(account.service_tracking_at_open);
  const payFirst = paymentTiming === "before_service";
  const shown = open || paid || !canOperate;
  const units = items.reduce((total, line) => total + unitsOf(line), 0);
  const ready = payFirst && !paid ? [] : items.filter((line) => served(line).ready > 0);
  const readyUnits = ready.reduce((total, line) => total + served(line).ready, 0);
  const deliverReady = () =>
    void sales.markServiceMovements(
      ready.map((item) => ({
        item,
        movement: "delivered" as const,
        quantity: String(served(item).ready),
      })),
    );

  if (splitting && !paid) return <AccountSplit {...props} close={() => setSplitting(false)} />;
  return (
    <>
      {items.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="flex min-h-11 flex-auto items-center justify-between whitespace-nowrap gap-2 rounded-lg bg-muted px-3 py-2 text-[0.8125rem]"
            aria-expanded={shown}
            disabled={paid || !canOperate}
            onClick={() => setOpen(!open)}
          >
            <span>
              {shown ? "▾" : "▸"} En la cuenta · {units}
            </span>
            <span className="tabular-nums">{money(sum(items))}</span>
          </button>
          {!paid && canOperate && account.table_id && units > 1 && (
            <Button variant="outline" disabled={ctx.working} onClick={() => setSplitting(true)}>
              Dividir
            </Button>
          )}
          {!shown && canOperate && readyUnits > 0 && (
            <Button variant="outline" disabled={ctx.working} onClick={deliverReady}>
              Entregar {readyUnits}
            </Button>
          )}
        </div>
      )}
      {shown ? (
        <ul className="min-h-0 flex-1 overflow-y-auto">
          {items.map((line) => (
            <LineRow
              key={line.id}
              line={line}
              money={money}
              tracking={tracking}
              blocked={payFirst && !paid}
              disabled={ctx.working || !canOperate}
              onMark={(movement, quantity) =>
                void sales.markServiceMovement(line, movement, String(quantity))
              }
            />
          ))}
        </ul>
      ) : (
        <ProductMenu draft={draft} onDraft={props.onDraft} products={products} ctx={ctx} />
      )}
      {!canOperate || paid ? null : draft.length > 0 ? (
        <CommitDraft
          label="Agregar"
          ctx={ctx}
          draft={draft}
          onCommit={() =>
            void sales.addItems(draft).then((saved) => {
              if (saved) props.onDraft([]);
            })
          }
        />
      ) : (
        <Footing {...props} />
      )}
    </>
  );
}

function LineRow({
  line,
  money,
  tracking,
  blocked,
  disabled,
  onMark,
}: {
  line: Line;
  money: (value: bigint) => string;
  tracking: boolean;
  blocked: boolean;
  disabled: boolean;
  onMark: (movement: "prepared" | "delivered", quantity: number) => void;
}) {
  const { ready, waiting } = served(line);
  const progress = [
    waiting && `${waiting} ${tracking ? "por preparar" : "por entregar"}`,
    ready && `${ready} ${ready === 1 ? "lista" : "listas"}`,
  ].filter(Boolean);
  const step: ["prepared" | "delivered", number, string] | null =
    ready > 0 && !blocked
      ? ["delivered", ready, "Entregar"]
      : waiting > 0 && tracking
        ? ["prepared", waiting, waiting > 1 ? "Listas" : "Lista"]
        : waiting > 0 && !blocked
          ? ["delivered", waiting, "Entregar"]
          : null;
  return (
    <li className={row}>
      <span className="grid min-h-12 min-w-0 flex-1 content-center">
        <span className="wrap-anywhere">
          {line.quantity ? `${line.quantity} × ` : ""}
          {line.product_name}
        </span>
        <small className="text-xs text-muted-foreground">
          {progress.length ? progress.join(" · ") : "Entregado"}
        </small>
      </span>
      <span className="text-[0.8125rem] tabular-nums">{money(amountOf(line))}</span>
      {step && (
        <Button
          size="sm"
          variant="outline"
          disabled={disabled}
          onClick={() => onMark(step[0], step[1])}
        >
          {step[2]}
          {step[1] > 1 ? ` ${step[1]}` : ""}
        </Button>
      )}
    </li>
  );
}

/** The one next step of the account: serve and charge it, or cancel it while it is empty. */
function Footing({ sales, ctx, account, money, onCharge }: AccountBodyProps) {
  const { items, paymentTiming } = sales;
  const [reason, setReason] = useState<string | null>(null);
  if (!items.length)
    return reason === null ? (
      <Button variant="ghost" onClick={() => setReason("")}>
        Cancelar cuenta sin cobro
      </Button>
    ) : (
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void sales.cancelEmptyAccount(reason);
        }}
      >
        <Input
          aria-label="Motivo de cancelación sin cobro"
          placeholder="Motivo"
          autoFocus
          maxLength={500}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
        <Button type="submit" variant="outline" disabled={ctx.working || !reason.trim()}>
          Cancelar cuenta
        </Button>
      </form>
    );
  const waiting = paymentTiming === "after_service" ? undelivered(items) : [];
  const units = waiting.reduce((count, move) => count + Number(move.quantity), 0);
  if (!ctx.can("payments.write"))
    return units ? (
      <p className="text-[0.8125rem] text-muted-foreground">Falta entregar {units}.</p>
    ) : null;
  return (
    <Button
      className={`${foot} min-h-12`}
      disabled={ctx.working}
      onClick={() => {
        // Served on the way to the charge, so nobody marks line by line what is already on the table.
        void sales.markServiceMovements(waiting, account).then(onCharge);
      }}
    >
      {units > 0 && `Entregar ${units} y `}
      {units > 0 ? "cobrar" : "Cobrar"} {money(sum(items))}
    </Button>
  );
}
