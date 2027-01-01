import { ChevronDown } from "lucide-react";
import { OrderDetail } from "./order-detail";
import { code, money, owed, when, type OrderBusiness, type ScheduledOrder } from "./order-model";
import { muted } from "./order-styles";

/** One order still to be handed over; it opens to show its detail. */
export function PendingOrder({
  order,
  business,
  today,
  expanded,
  collects,
  blocked,
  onToggle,
  onDeliver,
}: {
  order: ScheduledOrder;
  business: OrderBusiness;
  today: string;
  expanded: boolean;
  collects: boolean;
  blocked: boolean;
  onToggle: () => void;
  onDeliver: () => void;
}) {
  const balance = owed(order);
  return (
    <li className="border-t border-border">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={onToggle}
        className="grid w-full grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 rounded-md px-2 py-3 text-left hover:bg-muted"
      >
        <span className="min-w-0 wrap-anywhere">
          <b className="block text-[0.8125rem] font-semibold">{when(order, business.locale)}</b>
          {order.items.map(({ quantity, name }) => `${quantity} × ${name}`).join(", ")}
          <small className={`block ${muted}`}>
            {order.customer_name} · {code(order.number)}
          </small>
        </span>
        <span className="text-right tabular-nums">
          {money(BigInt(order.total_minor_units), business)}
          <small className={`block ${muted}`}>
            {balance ? `Saldo ${money(balance, business)}` : "Pagado"}
          </small>
        </span>
        <ChevronDown
          size={16}
          aria-hidden="true"
          className={`text-faint transition-transform ${expanded ? "rotate-180" : ""}`}
        />
      </button>
      {expanded && (
        <OrderDetail
          order={order}
          business={business}
          today={today}
          collects={collects}
          blocked={blocked}
          onDeliver={onDeliver}
        />
      )}
    </li>
  );
}
