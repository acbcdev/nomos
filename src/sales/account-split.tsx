import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AccountBodyProps } from "./account-body";
import { amountOf, halves, sum, unitsOf } from "./account-lines";
import { pressed, row } from "./account-styles";
import { Round } from "./product-menu";
import { ZERO } from "./sales-model";

/** Pick how many units of each product leave this account, and where they go. */
export function AccountSplit({
  sales,
  ctx,
  others,
  openAccount,
  money,
  close,
}: AccountBodyProps & { close: () => void }) {
  const { items } = sales;
  const [picked, setPicked] = useState(() => halves(items));
  const [to, setTo] = useState("");
  const destination = others.find((entry) => entry.id === to);
  const moves = items.flatMap((item) => {
    const units = picked[item.id] ?? 0;
    if (!units) return [];
    return [{ item, quantity: item.sale_mode === "amount" ? null : units }];
  });
  const count = moves.reduce((total, move) => total + (move.quantity ?? 1), 0);
  const amount = moves.reduce(
    (total, { item, quantity }) =>
      total +
      (quantity === null
        ? amountOf(item)
        : (amountOf(item) * BigInt(quantity)) / BigInt(unitsOf(item))),
    ZERO,
  );
  // Moving everything into a new account would only rename this one.
  const everything = items.every((line) => picked[line.id] === unitsOf(line));
  async function move() {
    const target = destination ?? (await openAccount());
    if (target && (await sales.moveItems(moves, target))) close();
  }
  return (
    <>
      <ul className="min-h-0 flex-1 overflow-y-auto">
        {items.map((line) => {
          const units = picked[line.id] ?? 0;
          const set = (next: number) => setPicked({ ...picked, [line.id]: next });
          return (
            <li key={line.id} className={`${row} ${units ? "bg-muted" : ""}`}>
              <span className="grid min-h-12 min-w-0 flex-1 content-center px-2">
                <span className="wrap-anywhere">{line.product_name}</span>
                <small className="text-xs text-muted-foreground tabular-nums">
                  {line.quantity ? `${line.quantity} · ` : ""}
                  {money(amountOf(line))}
                </small>
              </span>
              <Round
                label={`Dejar uno de ${line.product_name}`}
                disabled={!units}
                onClick={() => set(units - 1)}
              >
                <Minus />
              </Round>
              <b className="min-w-[2ch] text-center tabular-nums" aria-live="polite">
                {units}
              </b>
              <Round
                label={`Pasar uno de ${line.product_name}`}
                disabled={units >= unitsOf(line)}
                onClick={() => set(units + 1)}
              >
                <Plus />
              </Round>
            </li>
          );
        })}
      </ul>
      <div className="grid flex-none gap-2">
        <div className="flex flex-wrap gap-1" role="group" aria-label="Pasar a">
          {[{ id: "", name: "Cuenta nueva" }, ...others].map((entry) => (
            <button
              key={entry.id}
              type="button"
              className={`min-h-11 rounded-full border border-border px-3 text-[0.8125rem] ${pressed}`}
              aria-pressed={to === entry.id}
              onClick={() => setTo(entry.id)}
            >
              {entry.name}
            </button>
          ))}
        </div>
        <p className="flex justify-between gap-2 text-[0.8125rem] text-muted-foreground">
          Queda en esta cuenta <span className="tabular-nums">{money(sum(items) - amount)}</span>
        </p>
        <Button
          className="min-h-12"
          disabled={ctx.working || !count || (!destination && everything)}
          onClick={() => void move()}
        >
          {count ? `Pasar ${count} · ${money(amount)}` : "Elige qué pasar"}
        </Button>
        <Button variant="ghost" onClick={close}>
          Cancelar
        </Button>
      </div>
    </>
  );
}
