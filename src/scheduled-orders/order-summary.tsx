import {
  away,
  dayLabel,
  money,
  owed,
  prepByDay,
  when,
  type OrderBusiness,
  type ScheduledOrder,
} from "./order-model";
import { eyebrow, muted } from "./order-styles";

export function OrderSummary({
  orders,
  business,
  today,
}: {
  orders: ScheduledOrder[];
  business: OrderBusiness;
  today: string;
}) {
  const [next] = orders;
  const balance = orders.reduce((sum, order) => sum + owed(order), 0n);
  const advances = orders.reduce((sum, order) => sum + BigInt(order.advance_minor_units), 0n);
  return (
    <aside
      aria-label="Resumen de encargos"
      className="min-w-0 content-start self-start rounded-lg border border-border bg-card p-5"
    >
      {next ? (
        <div className="grid gap-5">
          <div>
            <p className={eyebrow}>Próxima entrega</p>
            <p className="mt-1 font-serif text-[1.375rem]">{when(next, business.locale)}</p>
            <p className={muted}>
              {away(today, next.due_date)} · {next.customer_name}
            </p>
          </div>
          <div>
            <p className={eyebrow}>Saldo por cobrar</p>
            <p className="mt-1 font-serif text-[1.375rem] tabular-nums">
              {money(balance, business)}
            </p>
            <p className={muted}>
              En {orders.length} {orders.length === 1 ? "encargo" : "encargos"} · anticipos
              recibidos {money(advances, business)}
            </p>
          </div>
          <div>
            <p className={eyebrow}>Por preparar</p>
            {prepByDay(orders).map(({ date, items }) => (
              <div key={date} className="mt-2">
                <p className="text-[0.8125rem] font-semibold">{dayLabel(date, business.locale)}</p>
                <ul className="text-[0.8125rem]">
                  {items.slice(0, 4).map(([name, quantity]) => (
                    <li
                      key={name}
                      className="flex justify-between gap-3 border-t border-border py-1.5"
                    >
                      <span>{name}</span>
                      <span className="tabular-nums">{quantity}</span>
                    </li>
                  ))}
                  {items.length > 4 && <li className={muted}>y {items.length - 4} más</li>}
                </ul>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <>
          <p className={eyebrow}>Sin encargos</p>
          <p className={`mt-1 ${muted}`}>
            Usa «Nuevo encargo» para armar un pedido que se entrega otro día.
          </p>
        </>
      )}
    </aside>
  );
}
