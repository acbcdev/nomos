import { useState, type ReactNode } from "react";
import { Minus, Pencil, Plus, Search } from "lucide-react";
import { formatMinorUnits } from "@/business/money";
import { State } from "@/business/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PayForm } from "./sales-account";
import { ZERO, type Account, type Line, type Product, type SalesContext } from "./sales-model";
import { tableAttention, tableTones, type TableView } from "./table-views";
import type { SalesState } from "./sales-sections";

type Draft = { productId: string; quantity: number; amount: string; operationId: string };

const amountOf = (line: Line) => BigInt(line.line_total_minor_units);
const unitsOf = (line: Line) => line.quantity ?? 1;
const sum = (lines: Line[]) => lines.reduce((total, line) => total + amountOf(line), ZERO);
const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("es");

function served(line: Line) {
  const delivered =
    line.delivered_quantity ?? (line.service_status === "delivered" ? unitsOf(line) : 0);
  const ready = line.ready_quantity ?? 0;
  return { ready, waiting: Math.max(0, unitsOf(line) - ready - delivered), delivered };
}

const pressed = "aria-pressed:border-foreground aria-pressed:bg-muted aria-pressed:hover:bg-muted";
const card = `grid min-h-12 max-w-36 flex-none content-center rounded-lg border border-border px-3 py-1 text-left text-[0.8125rem] hover:bg-muted ${pressed}`;
const row = "flex flex-wrap items-center gap-2 border-t border-border py-1";

/** The floor side panel: the accounts of one table and everything done to the selected one. */
export function TablePanel({
  sales,
  ctx,
  table,
}: {
  sales: SalesState;
  ctx: SalesContext;
  table: TableView;
}) {
  const { accounts, accountId, items, salesCache } = sales;
  const [drafts, setDrafts] = useState<Record<string, Draft[]>>({});
  const account = table.accounts.some((entry) => entry.id === accountId)
    ? accounts.find((entry) => entry.id === accountId)
    : undefined;
  const linesOf = (id: string) => (id === accountId ? items : (salesCache?.items[id] ?? []));
  const money = (value: bigint) =>
    formatMinorUnits(value, ctx.business.currency, ctx.business.locale);

  function nextName() {
    const taken = new Set(table.accounts.map((entry) => entry.name));
    let number = 1;
    while (taken.has(`Cuenta ${number}`)) number++;
    return `Cuenta ${number}`;
  }
  const openAccount = () =>
    sales.createAccount({ name: nextName(), serviceMode: "counter", tableId: table.id });

  const owed = table.accounts
    .filter((entry) => !entry.paid)
    .reduce((total, entry) => total + sum(linesOf(entry.id)), ZERO);

  return (
    <div className="flex min-w-0 flex-col gap-3 rounded-lg border border-border bg-card p-4 min-[900px]:sticky min-[900px]:top-[4.5rem] min-[900px]:max-h-[calc(100dvh-5.5rem)]">
      <header className="flex items-baseline justify-between gap-3">
        <h3 className="min-w-0 font-serif text-[1.625rem] leading-tight font-normal tracking-[-0.01em] wrap-anywhere">
          {table.name}
        </h3>
        <State tone={tableTones[table.attention]}>{tableAttention[table.attention].label}</State>
      </header>
      {table.accounts.length > 1 && (
        <p className="flex justify-between gap-2 text-[0.8125rem] text-muted-foreground">
          {table.accounts.length} cuentas · por cobrar
          <span className="tabular-nums">{money(owed)}</span>
        </p>
      )}
      <div className="flex flex-none gap-1 overflow-x-auto p-0.5" role="group" aria-label="Cuentas">
        {table.accounts.map((entry) => (
          <AccountCard
            key={entry.id}
            name={entry.name}
            detail={`${money(sum(linesOf(entry.id)))}${entry.paid ? " · pagada" : ""}`}
            selected={entry.id === accountId}
            renamable={!entry.paid && !ctx.working}
            onSelect={() => sales.selectSalesAccount(entry.id)}
            onRename={(name) => void sales.renameAccount(entry.id, name)}
          />
        ))}
        <button
          type="button"
          className={`${card} border-dashed`}
          disabled={ctx.working}
          onClick={() => void openAccount()}
        >
          + Cuenta
        </button>
      </div>
      {sales.error && (
        <p role="alert" className="text-[0.8125rem] text-destructive">
          {sales.error}
        </p>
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
        />
      ) : table.accounts.length ? (
        <p className="text-[0.8125rem] text-muted-foreground">Elige una cuenta.</p>
      ) : (
        table.status === "occupied" && (
          <Button
            variant="outline"
            disabled={ctx.working || !ctx.isOnline}
            onClick={() => void sales.releaseTable(table)}
          >
            Liberar mesa
          </Button>
        )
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
  draft: Draft[];
  onDraft: (draft: Draft[]) => void;
  openAccount: () => Promise<Account | undefined>;
  money: (value: bigint) => string;
};

function AccountBody(props: BodyProps) {
  const { sales, ctx, account, draft, money } = props;
  const { items, products, paymentTiming } = sales;
  const [open, setOpen] = useState(false);
  const [splitting, setSplitting] = useState(false);
  const paid = account.status === "paid";
  const tracking = Boolean(account.service_tracking_at_open);
  const payFirst = paymentTiming === "before_service";
  const shown = open || paid;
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
        <div className="flex gap-2">
          <button
            type="button"
            className="flex min-h-10 flex-1 justify-between gap-2 rounded-lg bg-muted px-3 py-2 text-[0.8125rem]"
            aria-expanded={shown}
            disabled={paid}
            onClick={() => setOpen(!open)}
          >
            <span>
              {shown ? "▾" : "▸"} En la cuenta · {units}
            </span>
            <span className="tabular-nums">{money(sum(items))}</span>
          </button>
          {!paid && units > 1 && (
            <Button variant="outline" disabled={ctx.working} onClick={() => setSplitting(true)}>
              Dividir
            </Button>
          )}
          {!shown && readyUnits > 0 && (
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
              disabled={ctx.working}
              onMark={(movement, quantity) =>
                void sales.markServiceMovement(line, movement, String(quantity))
              }
            />
          ))}
        </ul>
      ) : (
        <Menu draft={draft} onDraft={props.onDraft} products={products} money={money} />
      )}
      {draft.length > 0 && !paid ? (
        <Commit {...props} />
      ) : (
        !paid && <Footing {...props} deliverReady={deliverReady} readyUnits={readyUnits} />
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

/** Search and the catalog. Nothing reaches the account until it is confirmed. */
function Menu({
  products,
  draft,
  onDraft,
  money,
}: {
  products: Product[];
  draft: Draft[];
  onDraft: (draft: Draft[]) => void;
  money: (value: bigint) => string;
}) {
  const [query, setQuery] = useState("");
  const [asking, setAsking] = useState("");
  const [amount, setAmount] = useState("");
  const matches = products.filter((product) => plain(product.name).includes(plain(query.trim())));
  const entry = (productId: string, quantity: number, value = ""): Draft => ({
    productId,
    quantity,
    amount: value,
    // A changed line is a new operation; an unchanged one is retried under the same identifier.
    operationId: crypto.randomUUID(),
  });
  function step(productId: string, by: number) {
    const found = draft.find((line) => line.productId === productId);
    if (!found) return onDraft([...draft, entry(productId, by)]);
    const quantity = found.quantity + by;
    onDraft(
      draft.flatMap((line) =>
        line !== found ? [line] : quantity > 0 ? [entry(productId, quantity)] : [],
      ),
    );
  }
  return (
    <>
      <label className="relative block flex-none">
        <Search
          size={16}
          className="absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          type="search"
          className="pl-9"
          placeholder="Buscar producto"
          aria-label="Buscar producto"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      {matches.length ? (
        <ul className="min-h-0 flex-1 overflow-y-auto">
          {matches.map((product) => {
            const byAmount = product.sale_mode === "amount";
            const mine = draft.filter((line) => line.productId === product.id);
            const count = mine.reduce((total, line) => total + line.quantity, 0);
            const add = () =>
              byAmount ? (setAsking(product.id), setAmount("")) : step(product.id, 1);
            return (
              <li key={product.id} className={`${row} ${count ? "bg-muted" : ""}`}>
                <button
                  type="button"
                  className="grid min-h-12 min-w-0 flex-1 content-center px-2 text-left"
                  onClick={add}
                >
                  <span className="wrap-anywhere">{product.name}</span>
                  <small className="text-xs text-muted-foreground tabular-nums">
                    {byAmount ? "Por importe" : money(BigInt(product.price_minor_units))}
                  </small>
                </button>
                {count > 0 && (
                  <>
                    <Round
                      label={`Quitar uno de ${product.name}`}
                      onClick={() =>
                        byAmount
                          ? onDraft(draft.filter((line) => line !== mine.at(-1)))
                          : step(product.id, -1)
                      }
                    >
                      <Minus />
                    </Round>
                    <b className="min-w-[2ch] text-center tabular-nums" aria-live="polite">
                      {count}
                    </b>
                  </>
                )}
                <Round label={`Agregar ${product.name}`} onClick={add}>
                  <Plus />
                </Round>
                {asking === product.id && (
                  <form
                    className="flex w-full gap-2 px-2 pb-2"
                    onSubmit={(event) => {
                      event.preventDefault();
                      if (!amount.trim()) return;
                      onDraft([...draft, entry(product.id, 1, amount)]);
                      setAsking("");
                    }}
                  >
                    <Input
                      aria-label={`Importe de ${product.name}`}
                      inputMode="decimal"
                      autoFocus
                      value={amount}
                      onChange={(event) => setAmount(event.target.value)}
                    />
                    <Button type="submit" variant="outline" disabled={!amount.trim()}>
                      Poner
                    </Button>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-[0.8125rem] text-muted-foreground">
          {query ? `Nada con «${query}» en el catálogo.` : "Aún no hay productos."}
        </p>
      )}
    </>
  );
}

function Round({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <Button
      size="icon"
      variant="outline"
      className="size-11 flex-none"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </Button>
  );
}

function Commit({ sales, ctx, account, draft, onDraft, money }: BodyProps) {
  const { products, paymentTiming } = sales;
  const lines = draft.flatMap((line) => {
    const product = products.find((entry) => entry.id === line.productId);
    return product ? [{ ...line, product }] : [];
  });
  const count = lines.reduce((total, line) => total + line.quantity, 0);
  const lineServiceStatus =
    !account.service_tracking_at_open && paymentTiming !== "before_service"
      ? ("delivered" as const)
      : ("pending" as const);
  // Amounts are typed text, parsed when saved, so the total is only shown without them.
  const total = lines.some((line) => line.product.sale_mode === "amount")
    ? null
    : lines.reduce(
        (value, line) => value + BigInt(line.product.price_minor_units) * BigInt(line.quantity),
        ZERO,
      );
  async function add() {
    const saved = await sales.addItems(
      lines.map((line) => ({
        product: line.product,
        quantity: String(line.quantity),
        amount: line.amount,
        lineServiceStatus,
        operationId: line.operationId,
      })),
    );
    onDraft(draft.slice(saved));
  }
  return (
    <Button className="min-h-12 flex-none" disabled={ctx.working} onClick={() => void add()}>
      Agregar {count}
      {total === null ? "" : ` · ${money(total)}`}
    </Button>
  );
}

/** The one next step of the account: deliver, charge, or cancel it while it is empty. */
function Footing({
  sales,
  ctx,
  account,
  money,
  deliverReady,
  readyUnits,
}: BodyProps & { deliverReady: () => void; readyUnits: number }) {
  const { items, paymentTiming } = sales;
  const [paying, setPaying] = useState(false);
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
  const total = sum(items);
  const pending =
    paymentTiming === "after_service"
      ? items
          .filter((line) => line.service_status === "pending")
          .reduce((count, line) => count + served(line).ready + served(line).waiting, 0)
      : 0;
  if (paying && !pending)
    return (
      <div className="max-h-[60%] flex-none overflow-y-auto">
        <PayForm
          ctx={ctx}
          accountName={account.name}
          cashEntryMode={sales.cashEntryMode}
          totalMinor={total}
          totalLabel={money(total)}
          exactPaymentInput={sales.exactPaymentInput}
          payment={sales.payment}
          onPay={sales.pay}
        />
      </div>
    );
  return (
    <div className="grid flex-none gap-2">
      <Button
        className="min-h-12"
        disabled={ctx.working || pending > 0}
        onClick={() => setPaying(true)}
      >
        Cobrar {money(total)}
      </Button>
      {pending > 0 && (
        <p className="flex flex-wrap items-center gap-2 text-[0.8125rem] text-muted-foreground">
          Falta entregar {pending} antes de cobrar.
          {readyUnits === pending && (
            <Button size="sm" variant="outline" disabled={ctx.working} onClick={deliverReady}>
              Entregar todo
            </Button>
          )}
        </p>
      )}
    </div>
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
