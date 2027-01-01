import { useState } from "react";
import { Minus, Pencil, Plus } from "lucide-react";
import { State } from "@/business/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { panel, PanelHead } from "./panel";
import { ProductMenu, Round } from "./product-menu";
import { draftCount, draftTotal, moneyOf } from "./drafts";
import { ZERO, type Account, type Line, type SalesContext } from "./sales-model";
import {
  noTable,
  served,
  tableAttention,
  tableTones,
  undelivered,
  type TableView,
} from "./table-views";
import type { ItemDraft, SalesState } from "./use-sales";

const amountOf = (line: Line) => BigInt(line.line_total_minor_units);
const unitsOf = (line: Line) => line.quantity ?? 1;
const sum = (lines: Line[]) => lines.reduce((total, line) => total + amountOf(line), ZERO);
// On a phone the page scrolls under the next step; beside the floor the panel scrolls inside.
const foot = "sticky bottom-3 z-1 flex-none shadow-md min-[900px]:static min-[900px]:shadow-none";
const pressed = "aria-pressed:border-foreground aria-pressed:bg-muted aria-pressed:hover:bg-muted";
const card = `grid min-h-12 max-w-36 flex-none content-center rounded-lg border border-border px-3 py-1 text-left text-[0.8125rem] hover:bg-muted ${pressed}`;
const row = "flex flex-wrap items-center gap-2 border-t border-border py-1";

/**
 * The accounts of one table and everything done to the selected one. A free table starts at the
 * menu: its account opens with the first products.
 */
export function TablePanel({
  sales,
  ctx,
  table,
  canOperate,
  onCharge,
  onClose,
}: {
  sales: SalesState;
  ctx: SalesContext;
  table: TableView;
  /** False without an open cash shift: the accounts can only be read. */
  canOperate: boolean;
  onCharge: () => void;
  onClose: () => void;
}) {
  const { accounts, accountId, items, itemsByAccount } = sales;
  const [drafts, setDrafts] = useState<Record<string, ItemDraft[]>>({});
  const tableId = table.id === noTable ? null : table.id;
  const account = table.accounts.some((entry) => entry.id === accountId)
    ? accounts.find((entry) => entry.id === accountId)
    : undefined;
  const linesOf = (id: string) => (id === accountId ? items : (itemsByAccount[id] ?? []));
  const money = moneyOf(ctx);
  const fresh = drafts[""] ?? [];

  function nextName() {
    const taken = new Set(table.accounts.map((entry) => entry.name));
    let number = 1;
    while (taken.has(`Cuenta ${number}`)) number++;
    return `Cuenta ${number}`;
  }
  const openAccount = () =>
    sales.createAccount({
      name: nextName(),
      serviceMode: tableId ? "counter" : "takeout",
      tableId: tableId ?? undefined,
    });
  async function openWith(lines: ItemDraft[]) {
    if (await sales.addItems(lines, { id: tableId, name: nextName() }))
      setDrafts((all) => ({ ...all, "": [] }));
  }

  const owed = table.accounts
    .filter((entry) => !entry.paid)
    .reduce((total, entry) => total + sum(linesOf(entry.id)), ZERO);

  return (
    <div className={panel}>
      <PanelHead title={table.name} onClose={onClose}>
        <State tone={tableTones[table.attention]}>{tableAttention[table.attention].label}</State>
      </PanelHead>
      {table.accounts.length > 1 && (
        <p className="flex justify-between gap-2 text-[0.8125rem] text-muted-foreground">
          {table.accounts.length} cuentas · por cobrar
          <span className="tabular-nums">{money(owed)}</span>
        </p>
      )}
      {table.accounts.length > 0 && (
        <div
          className="flex flex-none gap-1 overflow-x-auto p-0.5"
          role="group"
          aria-label="Cuentas"
        >
          {table.accounts.map((entry) => (
            <AccountCard
              key={entry.id}
              name={entry.name}
              detail={`${money(sum(linesOf(entry.id)))}${entry.paid ? " · pagada" : ""}`}
              selected={entry.id === accountId}
              renamable={!entry.paid && canOperate}
              onSelect={() => sales.selectSalesAccount(entry.id)}
              onRename={(name) => void sales.renameAccount(entry.id, name)}
            />
          ))}
          <button
            type="button"
            className={`${card} border-dashed`}
            disabled={ctx.working || !canOperate}
            onClick={() => void openAccount()}
          >
            + Cuenta
          </button>
        </div>
      )}
      {account ? (
        <AccountBody
          key={account.id}
          sales={sales}
          ctx={ctx}
          account={account}
          others={table.accounts.flatMap((entry) =>
            entry.id !== account.id && !entry.paid
              ? (accounts.find((candidate) => candidate.id === entry.id) ?? [])
              : [],
          )}
          draft={drafts[account.id] ?? []}
          onDraft={(draft) => setDrafts((all) => ({ ...all, [account.id]: draft }))}
          openAccount={openAccount}
          money={money}
          canOperate={canOperate}
          onCharge={onCharge}
        />
      ) : table.accounts.length > 0 ? (
        <p className="text-[0.8125rem] text-muted-foreground">Elige una cuenta.</p>
      ) : canOperate ? (
        <>
          <ProductMenu
            products={sales.products}
            draft={fresh}
            onDraft={(draft) => setDrafts((all) => ({ ...all, "": draft }))}
            ctx={ctx}
          />
          {fresh.length > 0 && (
            <Commit
              label="Abrir cuenta con"
              ctx={ctx}
              draft={fresh}
              onCommit={() => void openWith(fresh)}
            />
          )}
        </>
      ) : (
        <p className="text-[0.8125rem] text-muted-foreground">
          Abre la caja para atender esta mesa.
        </p>
      )}
    </div>
  );
}

/** Tapping the selected card again renames it in place: leaving saves, Escape restores. */
function AccountCard({
  name,
  detail,
  selected,
  renamable,
  onSelect,
  onRename,
}: {
  name: string;
  detail: string;
  selected: boolean;
  renamable: boolean;
  onSelect: () => void;
  onRename: (name: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const amount = <small className="text-muted-foreground tabular-nums">{detail}</small>;
  if (selected && editing)
    return (
      <span className="grid min-h-12 max-w-36 flex-none content-center rounded-lg border border-foreground bg-muted px-3 py-1 text-[0.8125rem]">
        <input
          aria-label="Nombre de la cuenta"
          className="max-w-full min-w-[2ch] bg-transparent outline-none field-sizing-content"
          size={Math.max(2, name.length)}
          autoFocus
          maxLength={120}
          enterKeyHint="done"
          defaultValue={name}
          onFocus={(event) => event.target.select()}
          onBlur={(event) => {
            onRename(event.target.value);
            setEditing(false);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") event.currentTarget.value = name;
            if (event.key === "Escape" || event.key === "Enter") event.currentTarget.blur();
          }}
        />
        {amount}
      </span>
    );
  return (
    <button
      type="button"
      className={card}
      title={selected && renamable ? "Cambiar nombre" : name}
      aria-pressed={selected}
      onClick={() => (selected ? renamable && setEditing(true) : onSelect())}
    >
      <span className="flex min-w-0 items-center gap-2">
        <span className="truncate">{name}</span>
        {selected && renamable && (
          <Pencil size={12} className="flex-none text-muted-foreground" aria-hidden="true" />
        )}
      </span>
      {amount}
    </button>
  );
}

type BodyProps = {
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

function AccountBody(props: BodyProps) {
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

  if (splitting && !paid) return <Split {...props} close={() => setSplitting(false)} />;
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
        <Commit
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

/** What was chosen and not saved yet, as one button. */
function Commit({
  label,
  disabled,
  ctx,
  draft,
  onCommit,
}: {
  label: string;
  disabled?: boolean;
  ctx: SalesContext;
  draft: ItemDraft[];
  onCommit: () => void;
}) {
  const total = draftTotal(draft, ctx);
  return (
    <Button className={`${foot} min-h-12`} disabled={ctx.working || disabled} onClick={onCommit}>
      {label} {draftCount(draft)}
      {total === null ? "" : ` · ${moneyOf(ctx)(total)}`}
    </Button>
  );
}

/** The one next step of the account: serve and charge it, or cancel it while it is empty. */
function Footing({ sales, ctx, account, money, onCharge }: BodyProps) {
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

/** Starting point of a split: whole units, dearest first, each to whichever side owes less. */
function halves(lines: Line[]) {
  const picked: Record<string, number> = {};
  let stays = 0;
  let leaves = 0;
  lines
    .flatMap((line) => {
      const units = unitsOf(line);
      const price = Number(amountOf(line)) / units;
      return Array.from({ length: units }, () => ({ id: line.id, price }));
    })
    .sort((a, b) => b.price - a.price)
    .forEach(({ id, price }) => {
      if (stays <= leaves) stays += price;
      else {
        leaves += price;
        picked[id] = (picked[id] ?? 0) + 1;
      }
    });
  return picked;
}

/** Pick how many units of each product leave this account, and where they go. */
function Split({
  sales,
  ctx,
  others,
  openAccount,
  money,
  close,
}: BodyProps & { close: () => void }) {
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
