import { useState } from "react";
import { formatMinorUnits } from "@/business/money";
import { Empty, Section } from "@/business/page";
import { Button } from "@/components/ui/button";
import { methodLabel } from "@/sales/payment-methods";
import type { HomeBusiness } from "./home-view";

export type DirectTicket = {
  id: string;
  paid_at: string;
  summary: string;
  method: string;
  total_minor_units: string;
};

const SHOWN = 3;

/** Direct sales charged in the open cash shift; read only. */
export function HomeDirectSales({
  tickets,
  business,
}: {
  tickets: DirectTicket[];
  business: HomeBusiness;
}) {
  const [all, setAll] = useState(false);
  const money = (value: bigint) => formatMinorUnits(value, business.currency, business.locale);
  const time = new Intl.DateTimeFormat(business.locale, {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: business.time_zone,
  });
  const total = tickets.reduce((sum, ticket) => sum + BigInt(ticket.total_minor_units), BigInt(0));
  return (
    <Section
      id="home-direct-sales"
      title="Ventas directas"
      count={
        tickets.length
          ? `${tickets.length} ${tickets.length === 1 ? "ticket" : "tickets"} · ${money(total)}`
          : undefined
      }
    >
      {!tickets.length && (
        <Empty title="Sin ventas directas en este turno">
          Lo que cobres con «Venta directa», sin abrir una cuenta, queda en esta lista.
        </Empty>
      )}
      <ul>
        {(all ? tickets : tickets.slice(0, SHOWN)).map((ticket) => (
          <li
            key={ticket.id}
            className="grid grid-cols-[auto_minmax(0,1fr)_auto] gap-x-3 border-t border-border py-2.5"
          >
            <span className="text-[0.8125rem] text-muted-foreground tabular-nums">
              {time.format(new Date(ticket.paid_at))}
            </span>
            <span className="wrap-anywhere">
              {ticket.summary}
              <small className="block text-xs text-muted-foreground">
                {methodLabel(ticket.method)}
              </small>
            </span>
            <span className="tabular-nums">{money(BigInt(ticket.total_minor_units))}</span>
          </li>
        ))}
      </ul>
      {tickets.length > SHOWN && (
        <Button type="button" variant="link" className="px-0" onClick={() => setAll(!all)}>
          {all ? "Ver menos" : `Ver los ${tickets.length}`}
        </Button>
      )}
    </Section>
  );
}
