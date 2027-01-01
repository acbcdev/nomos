import { formatMinorUnits } from "@/business/money";

export type OrderItem = {
  product_id: string;
  name: string;
  quantity: number;
  unit_price_minor_units: string;
};
export type ScheduledOrder = {
  id: string;
  /** The server gives it: null until the order syncs. */
  number: number | null;
  customer_name: string;
  customer_phone: string;
  /** Calendar date and time in the business time zone. */
  due_date: string;
  due_time: string;
  note: string;
  items: OrderItem[];
  total_minor_units: string;
  /** What the customer has paid so far, without what was returned. */
  advance_minor_units: string;
  status: "pending" | "delivered";
  /** Null while pending, and when this member may not read it. */
  delivered_at: string | null;
  /** Every method it was paid with, oldest first. */
  methods: string[];
};
export type OrderBusiness = { id: string; locale: string; currency: string; time_zone: string };

export const code = (number: number | null) =>
  number === null ? "E-nuevo" : `E-${String(number).padStart(3, "0")}`;
export const owed = (order: ScheduledOrder) =>
  BigInt(order.total_minor_units) - BigInt(order.advance_minor_units);
export const money = (value: bigint, business: OrderBusiness) =>
  formatMinorUnits(value, business.currency, business.locale);

/** Today's date (YYYY-MM-DD) and time (HH:MM) in the business time zone. */
export function businessNow(now: Date, timeZone: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(now)
      .map(({ type, value }) => [type, value]),
  );
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}`,
  };
}

const utc = (date: string) => new Date(`${date}T00:00:00Z`);
export const addDays = (date: string, days: number) =>
  new Date(utc(date).getTime() + days * 864e5).toISOString().slice(0, 10);
export const weekday = (date: string) => utc(date).getUTCDay();
export const daysBetween = (from: string, to: string) =>
  Math.round((utc(to).getTime() - utc(from).getTime()) / 864e5);

export function dayLabel(date: string, locale: string) {
  const label = new Intl.DateTimeFormat(locale, {
    weekday: "long",
    day: "numeric",
    timeZone: "UTC",
  }).format(utc(date));
  return label.charAt(0).toUpperCase() + label.slice(1).replace(",", "");
}
export const when = (order: ScheduledOrder, locale: string) =>
  `${dayLabel(order.due_date, locale)} · ${order.due_time.slice(0, 5).replace(/^0/, "")}`;

export function away(today: string, date: string) {
  const days = daysBetween(today, date);
  if (days < 0) return "atrasado";
  return days === 0 ? "hoy" : days === 1 ? "mañana" : `en ${days} días`;
}

/** Units to prepare per product, for the next two delivery days. */
export function prepByDay(orders: ScheduledOrder[]) {
  const days = new Map<string, Map<string, number>>();
  for (const order of orders)
    for (const { name, quantity } of order.items) {
      const day = days.get(order.due_date) ?? new Map<string, number>();
      day.set(name, (day.get(name) ?? 0) + quantity);
      days.set(order.due_date, day);
    }
  return [...days]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(0, 2)
    .map(([date, items]) => ({ date, items: [...items] }));
}

/** Product ids ordered by how much they have been ordered. */
export function frequentProductIds(orders: ScheduledOrder[]) {
  const count = new Map<string, number>();
  for (const order of orders)
    for (const item of order.items)
      count.set(item.product_id, (count.get(item.product_id) ?? 0) + item.quantity);
  return [...count].sort((a, b) => b[1] - a[1]).map(([id]) => id);
}
