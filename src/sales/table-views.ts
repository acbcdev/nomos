import type { Line as SalesLine } from "./sales-model";
import type { SaleAccount, SaleItem, SaleTable } from "./storage";

type Account = Pick<
  SaleAccount,
  | "id"
  | "name"
  | "table_id"
  | "status"
  | "service_mode"
  | "payment_timing_at_open"
  | "service_tracking_at_open"
  | "service_status"
>;
type Line = Pick<SaleItem, "quantity" | "service_status" | "ready_quantity" | "delivered_quantity">;

type PaymentTiming = Record<Account["service_mode"], "before_service" | "after_service">;

export type Attention =
  | "deliver"
  | "pay"
  | "prepare"
  | "capture"
  | "active"
  | "release"
  | "available";

export const tableAttention: Record<Attention, { label: string; priority: number }> = {
  deliver: { label: "Por entregar", priority: 0 },
  pay: { label: "Por cobrar", priority: 1 },
  prepare: { label: "Por preparar", priority: 2 },
  capture: { label: "Sin productos", priority: 3 },
  active: { label: "En atención", priority: 4 },
  release: { label: "Por liberar", priority: 5 },
  available: { label: "Disponible", priority: 6 },
};

export const tableTones = {
  deliver: "ok",
  active: "ok",
  pay: "warn",
  release: "warn",
  prepare: "info",
  capture: "none",
  available: "none",
} as const satisfies Record<Attention, "ok" | "warn" | "info" | "none">;

export function accountAttention(
  account: Account,
  lines: Line[] | undefined,
  timings: PaymentTiming,
): Attention {
  if (!lines) return "active";
  if (!lines.length) return account.status === "paid" ? "active" : "capture";
  const waitsForPayment =
    (account.payment_timing_at_open ?? timings[account.service_mode]) === "before_service";
  const canDeliver = !waitsForPayment || account.status === "paid";
  const pending = lines.filter(
    (line) =>
      line.service_status !== "delivered" && (line.delivered_quantity ?? 0) < (line.quantity ?? 1),
  );
  if (
    canDeliver &&
    pending.some((line) => !account.service_tracking_at_open || (line.ready_quantity ?? 0) > 0)
  )
    return "deliver";
  if (account.status !== "paid" && (waitsForPayment || !pending.length)) return "pay";
  if (account.service_tracking_at_open && pending.length) return "prepare";
  return "active";
}

export function describeSalesTables(
  tables: readonly SaleTable[],
  accounts: readonly Account[],
  items: Readonly<Record<string, Line[]>>,
  timings: PaymentTiming,
) {
  const accountsByTable = new Map<
    string,
    { id: string; name: string; paid: boolean; attention: Attention }[]
  >();
  for (const account of accounts) {
    if (
      !account.table_id ||
      account.status === "cancelled" ||
      (account.status === "paid" && account.service_status === "completed")
    )
      continue;
    const entries = accountsByTable.get(account.table_id) ?? [];
    entries.push({
      id: account.id,
      name: account.name,
      paid: account.status === "paid",
      attention: accountAttention(account, items[account.id], timings),
    });
    accountsByTable.set(account.table_id, entries);
  }
  return tables.map((table) => {
    const tableAccounts = accountsByTable.get(table.id) ?? [];
    const first = tableAccounts.reduce<Attention | null>(
      (priority, account) =>
        priority === null ||
        tableAttention[account.attention].priority < tableAttention[priority].priority
          ? account.attention
          : priority,
      null,
    );
    return {
      ...table,
      accounts: tableAccounts,
      attention: first ?? (table.status === "occupied" ? "release" : "available"),
    };
  });
}

export type TableView = ReturnType<typeof describeSalesTables>[number];

/** The place of the accounts opened without a table. */
export const noTable = "sin-mesa";

/** Units of a line by where they are: still to make, ready to take out, or handed over. */
export function served(line: SalesLine) {
  const units = line.quantity ?? 1;
  const delivered = line.delivered_quantity ?? (line.service_status === "delivered" ? units : 0);
  const ready = line.ready_quantity ?? 0;
  return { ready, waiting: Math.max(0, units - ready - delivered), delivered };
}

/** One movement per line that hands over everything that is left. */
export const undelivered = (lines: SalesLine[]) =>
  lines.flatMap((item) => {
    const { ready, waiting } = served(item);
    return ready + waiting
      ? [{ item, movement: "delivered" as const, quantity: String(ready + waiting) }]
      : [];
  });
