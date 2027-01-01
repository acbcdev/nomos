import { Button } from "@/components/ui/button";
import {
  away,
  code,
  money,
  owed,
  when,
  type OrderBusiness,
  type ScheduledOrder,
} from "./order-model";
import { eyebrow, muted } from "./order-styles";

export function OrderDetail({
  order,
  business,
  today,
  collects,
  blocked,
  onDeliver,
}: {
  order: ScheduledOrder;
  business: OrderBusiness;
  today: string;
  collects: boolean;
  blocked: boolean;
  onDeliver: () => void;
}) {
  const balance = owed(order);
  const amounts = [
    ["Total", money(BigInt(order.total_minor_units), business)],
    ["Anticipo recibido", money(BigInt(order.advance_minor_units), business)],
    ["Saldo por cobrar", money(balance, business)],
  ];
  return (
    <div role="region" aria-label={`Encargo ${code(order.number)}`} className="px-2 pb-4">
      <p className={eyebrow}>
        {code(order.number)} · Por entregar {away(today, order.due_date)}
      </p>
      <h3 className="mt-1 font-serif text-[1.625rem] leading-tight font-normal wrap-anywhere">
        {order.customer_name}
      </h3>
      <p className={muted}>
        {when(order, business.locale)}
        {order.customer_phone && ` · ${order.customer_phone}`}
      </p>
      <ul className="mt-3 text-[0.8125rem]">
        {order.items.map((item) => (
          <li
            key={item.product_id}
            className="flex justify-between gap-3 border-t border-border py-2"
          >
            <span>
              {item.quantity} × {item.name}
            </span>
            <span className="tabular-nums">
              {money(BigInt(item.unit_price_minor_units) * BigInt(item.quantity), business)}
            </span>
          </li>
        ))}
      </ul>
      <dl className="border-t border-border pt-2 text-[0.875rem]">
        {amounts.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-3 py-0.5">
            <dt>{label}</dt>
            <dd className="tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {order.note && <p className="mt-2 text-[0.875rem] wrap-anywhere">{order.note}</p>}
      <Button
        type="button"
        className="mt-3"
        disabled={blocked || (balance > 0n && !collects)}
        onClick={onDeliver}
      >
        {balance ? `Entregar y cobrar ${money(balance, business)}` : "Entregar"}
      </Button>
      {balance > 0n && !collects && (
        <p className={`mt-1 ${muted}`}>
          Abre la caja para cobrar el saldo. Hace falta el permiso «Cobrar en efectivo».
        </p>
      )}
    </div>
  );
}
