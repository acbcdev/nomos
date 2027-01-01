import { Empty, Section } from "@/business/page";
import { businessNow, away, code, when, type ScheduledOrder } from "@/scheduled-orders/order-model";
import { HomeLink } from "./home-panels";
import type { HomeBusiness } from "./home-view";

/** The next deliveries; everything else about them lives in Encargos. */
export function HomeUpcomingOrders({
  orders,
  business,
  now,
}: {
  orders: ScheduledOrder[];
  business: HomeBusiness;
  now: Date;
}) {
  const pending = orders.filter(({ status }) => status === "pending");
  const today = businessNow(now, business.time_zone).date;
  return (
    <Section
      id="home-orders"
      title="Próximos encargos"
      count={pending.length || undefined}
      action={
        <a
          className="text-[0.8125rem] font-semibold underline decoration-border underline-offset-[3px]"
          href="/encargos"
        >
          Ir a Encargos
        </a>
      }
    >
      <ul>
        {pending.slice(0, 3).map((order) => (
          <li key={order.id} className="border-t border-border py-2.5">
            <b className="block text-[0.8125rem] font-semibold">{when(order, business.locale)}</b>
            <span className="text-[0.8125rem] text-muted-foreground wrap-anywhere">
              {order.customer_name} · {code(order.number)} · {away(today, order.due_date)}
            </span>
          </li>
        ))}
      </ul>
      {!pending.length && (
        <Empty
          title="No hay encargos por entregar"
          action={
            <HomeLink className="-my-2" href="/encargos#nuevo">
              Anotar un encargo
            </HomeLink>
          }
        >
          Los pedidos para otro día aparecen aquí con su fecha y su hora.
        </Empty>
      )}
    </Section>
  );
}
