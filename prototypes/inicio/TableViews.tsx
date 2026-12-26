import type { CSSProperties } from "react";
import { money } from "../marco/demo";
import { tone, totalOf, type Salon, type Ticket } from "./salon";
import { areas, grid, kinds, tables, type Kind, type Table } from "./seating";

// Top-view glyphs, hairline strokes. Table top uses .g-top, chairs .g-seat.
export function Glyph({ kind }: { kind: Kind }) {
  const seat = (x: number, y: number, w: number, h: number) => (
    <rect className="g-seat" x={x} y={y} width={w} height={h} rx={Math.min(w, h) / 2} />
  );
  return (
    <svg className="g" viewBox="0 0 64 48" aria-hidden="true">
      {kind === "redonda" && (
        <>
          {seat(27, 6, 10, 4)}
          {seat(27, 38, 10, 4)}
          <circle className="g-top" cx="32" cy="24" r="10" />
        </>
      )}
      {kind === "alta" && (
        <>
          <circle className="g-seat" cx="19" cy="24" r="3.5" />
          <circle className="g-seat" cx="45" cy="24" r="3.5" />
          <circle className="g-top" cx="32" cy="24" r="8" />
        </>
      )}
      {kind === "cuadrada" && (
        <>
          {seat(27, 5, 10, 4)}
          {seat(27, 39, 10, 4)}
          {seat(15, 19, 4, 10)}
          {seat(45, 19, 4, 10)}
          <rect className="g-top" x="21" y="13" width="22" height="22" rx="3" />
        </>
      )}
      {kind === "rectangular" && (
        <>
          {seat(18, 6, 10, 4)}
          {seat(36, 6, 10, 4)}
          {seat(18, 38, 10, 4)}
          {seat(36, 38, 10, 4)}
          {seat(5, 19, 4, 10)}
          {seat(55, 19, 4, 10)}
          <rect className="g-top" x="13" y="14" width="38" height="20" rx="3" />
        </>
      )}
      {kind === "rectangular4" && (
        <>
          {seat(19.5, 6, 10, 4)}
          {seat(34.5, 6, 10, 4)}
          {seat(19.5, 38, 10, 4)}
          {seat(34.5, 38, 10, 4)}
          <rect className="g-top" x="16" y="14" width="32" height="20" rx="3" />
        </>
      )}
      {kind === "sofa" && (
        <>
          <rect className="g-seat" x="14" y="5" width="36" height="7" rx="3.5" />
          <rect className="g-seat" x="14" y="36" width="36" height="7" rx="3.5" />
          <rect className="g-top" x="18" y="16" width="28" height="16" rx="3" />
        </>
      )}
    </svg>
  );
}

const short = {
  "Por cobrar": "Por cobrar",
  "En servicio": "En servicio",
  "En preparación": "Preparando",
} as const;

function State({ ticket }: { ticket?: Ticket }) {
  if (!ticket) return <small className="t-free">Libre</small>;
  const total = totalOf(ticket);
  return (
    <span className="t-state">
      <span className="n-state" data-tone={total ? tone[ticket.status] : "ok"}>
        {total ? short[ticket.status] : "Recién abierta"}
      </span>
      {total > 0 && <span className="n-amount">{money(total)}</span>}
    </span>
  );
}

function tableInfo(salon: Salon, table: Table) {
  const ticket = salon.byTable(table.name);
  return {
    ticket,
    state: ticket ? (ticket.status === "Por cobrar" ? "bill" : "busy") : "free",
    selected: !!ticket && salon.selected?.code === ticket.code,
    // Tapping the selected table again clears the selection.
    pick: () => {
      if (!ticket) salon.openTable(table.name);
      else salon.select(salon.selected?.code === ticket.code ? null : ticket.code);
    },
    label: `${table.name}, ${kinds[table.kind].label.toLowerCase()} de ${kinds[table.kind].seats}, ${
      ticket ? `${ticket.status}, ${money(totalOf(ticket))}` : "libre, abrir cuenta"
    }`,
  };
}

function occupied(salon: Salon, area: string) {
  const list = tables.filter((t) => t.area === area);
  return `${list.filter((t) => salon.byTable(t.name)).length} de ${list.length}`;
}

function Silhouette({ salon, table }: { salon: Salon; table: Table }) {
  const t = tableInfo(salon, table);
  return (
    <button
      className="t-sil"
      data-kind={table.kind}
      data-state={t.state}
      aria-pressed={t.selected}
      aria-label={t.label}
      onClick={t.pick}
    >
      <span className="t-sil-art">
        <Glyph kind={table.kind} />
        <b>{table.name.slice(-2)}</b>
      </span>
      <State ticket={t.ticket} />
    </button>
  );
}

export type Selection = "solido" | "tarjeta" | "estado";

// One block holds every table. Areas are regions inside it; each table sits in a cell of its area.
function Floor({ salon, select }: { salon: Salon; select: Selection }) {
  return (
    <div
      className="p-floor"
      data-select={select}
      style={{ "--cols": areas.map((a) => `${grid(a).cols}fr`).join(" ") } as CSSProperties}
    >
      {areas.map((area, i) => (
        <section
          key={area}
          className="p-area"
          data-i={i}
          aria-label={area}
          style={{ "--c": grid(area).cols, "--r": grid(area).rows } as CSSProperties}
        >
          <p className="p-area-name">
            {area} <small>{occupied(salon, area)}</small>
          </p>
          <ul>
            {tables
              .filter((t) => t.area === area)
              .map((table) => (
                <li key={table.name} style={{ gridColumn: table.col, gridRow: table.row }}>
                  <Silhouette salon={salon} table={table} />
                </li>
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

// Foco on the Tinte floor: other tables dim. Only the selected table's look changes.
// 1 · Sólido: soft accent fill over the whole table, table top solid accent.
export const Solido = ({ salon }: { salon: Salon }) => <Floor salon={salon} select="solido" />;
// 2 · Tarjeta: solid accent card, the table drawn inverted on it.
export const Tarjeta = ({ salon }: { salon: Salon }) => <Floor salon={salon} select="tarjeta" />;
// 3 · Estado: the selection takes the table's status color, so state is never lost.
export const Estado = ({ salon }: { salon: Salon }) => <Floor salon={salon} select="estado" />;
