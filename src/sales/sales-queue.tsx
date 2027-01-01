import { State } from "@/business/page";
import { Button } from "@/components/ui/button";
import { moneyOf } from "./drafts";
import { panel, PanelHead } from "./panel";
import { ZERO, type Account, type Line, type SalesContext } from "./sales-model";
import {
  accountAttention,
  served,
  tableAttention,
  tableTones,
  type Attention,
} from "./table-views";
import type { SalesState } from "./use-sales";

const totalOf = (lines: Line[]) =>
  lines.reduce((sum, line) => sum + BigInt(line.line_total_minor_units), ZERO);

/** Units of a line that the next step of its account is about. */
function unitsFor(attention: Attention, line: Line) {
  const { ready, waiting } = served(line);
  if (attention === "prepare") return waiting;
  // Without preparation tracking everything that waits is ready to go.
  if (attention === "deliver") return ready || waiting;
  return line.quantity ?? 1;
}

/** Every open account by what it needs next, with that step one tap away. */
export function SalesQueue({
  sales,
  ctx,
  canOperate,
  onOpen,
  onCharge,
}: {
  sales: SalesState;
  ctx: SalesContext;
  canOperate: boolean;
  onOpen: (account: Account) => void;
  onCharge: (account: Account) => void;
}) {
  const { business } = ctx;
  const money = moneyOf(ctx);
  const timings = {
    counter: business.counter_payment_timing,
    takeout: business.takeout_payment_timing,
  };
  const tasks = sales.accounts
    .map((account) => {
      const lines = sales.itemsByAccount[account.id] ?? [];
      const attention = accountAttention(account, lines, timings);
      // Only what is ready goes out; the rest of the account keeps its own pace.
      const tracked = account.service_tracking_at_open;
      const mine = lines.filter((line) =>
        attention === "deliver" && tracked
          ? served(line).ready > 0
          : attention === "deliver" || attention === "prepare"
            ? unitsFor(attention, line) > 0
            : true,
      );
      return { account, lines, mine, attention };
    })
    .toSorted(
      (a, b) =>
        tableAttention[a.attention].priority - tableAttention[b.attention].priority ||
        a.account.created_at.localeCompare(b.account.created_at),
    );
  const owed = tasks.reduce(
    (sum, { account, lines }) => (account.status === "paid" ? sum : sum + totalOf(lines)),
    ZERO,
  );
  const placeOf = (account: Account) =>
    sales.tables.find((table) => table.id === account.table_id)?.name;

  /** «Cuenta 1» says nothing while it is the only one on the table. */
  const alone = (account: Account) =>
    /^Cuenta \d+$/.test(account.name) &&
    sales.accounts.filter((other) => other.table_id === account.table_id).length === 1;

  return (
    <section className={panel} aria-label="Por atender">
      <PanelHead title="Por atender">
        {owed > ZERO && (
          <p className="text-[0.8125rem] text-muted-foreground">
            Por cobrar{" "}
            <span className="font-semibold text-foreground tabular-nums">{money(owed)}</span>
          </p>
        )}
      </PanelHead>
      {tasks.length ? (
        <ul className="min-h-0 flex-1 overflow-y-auto">
          {tasks.map(({ account, lines, mine, attention }) => {
            const place = placeOf(account);
            const units = mine.reduce((sum, line) => sum + unitsFor(attention, line), 0);
            const move = (movement: "prepared" | "delivered") =>
              void sales.markServiceMovements(
                mine.map((item) => ({
                  item,
                  movement,
                  quantity: String(unitsFor(attention, item)),
                })),
                account,
              );
            const step: [label: string, run: () => void] =
              attention === "deliver"
                ? [`Entregar ${units}`, () => move("delivered")]
                : attention === "prepare"
                  ? [units > 1 ? `Listas ${units}` : "Lista", () => move("prepared")]
                  : attention === "pay" && ctx.can("payments.write")
                    ? [`Cobrar ${money(totalOf(lines))}`, () => onCharge(account)]
                    : ["Abrir", () => onOpen(account)];
            return (
              <li key={account.id} className="flex items-center gap-2 border-t border-border py-2">
                <button
                  type="button"
                  className="min-h-12 min-w-0 flex-1 rounded-md px-1 text-left hover:bg-muted"
                  onClick={() => onOpen(account)}
                >
                  <b className="block truncate font-semibold">
                    {place && alone(account)
                      ? place
                      : [place, account.name].filter(Boolean).join(" · ")}
                  </b>
                  <span className="flex min-w-0 items-baseline gap-2 text-[0.8125rem] text-muted-foreground">
                    <State tone={tableTones[attention]} className="flex-none">
                      {tableAttention[attention].label}
                    </State>
                    <span className="truncate">
                      {mine
                        .map((line) => `${unitsFor(attention, line)} ${line.product_name}`)
                        .join(", ") || "Sin productos todavía"}
                    </span>
                  </span>
                </button>
                <Button
                  variant="outline"
                  className="min-h-11 flex-none tabular-nums"
                  disabled={ctx.working || !canOperate}
                  aria-label={`${step[0]}, ${place ?? account.name}`}
                  onClick={step[1]}
                >
                  {step[0]}
                </Button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-[0.8125rem] text-muted-foreground">
          {canOperate
            ? "Nada pendiente. Toca una mesa libre o cobra una venta directa."
            : "No hay cuentas abiertas."}
        </p>
      )}
    </section>
  );
}
