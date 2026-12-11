import { useState } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { BookClosed, BookEditor, BookStatus, BookTools, LocalTag, MovementAmount } from "./book-ui";
import { RecordButton, SectionTitle } from "./cash-ui";
import { type CashDemo } from "./demo";

const filters = [
  ["all", "Todos"],
  ["in", "Entradas"],
  ["out", "Retiros"],
] as const;
const fold = (text: string) =>
  text
    .toLocaleLowerCase("es")
    .normalize("NFD")
    .replace(/\p{Mark}/gu, "");

export function Registro({ demo }: { demo: CashDemo }) {
  return demo.register ? (
    <ActiveBook demo={demo} />
  ) : (
    <div className="cash-variant book-variant">
      <BookClosed demo={demo} />
    </div>
  );
}

function ActiveBook({ demo }: { demo: CashDemo }) {
  const [editing, setEditing] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<(typeof filters)[number][0]>("all");

  const rows = demo.movements.filter(
    (movement) =>
      (filter === "all" || filter === movement.direction) &&
      fold(`${movement.reason} ${movement.actor} ${movement.device}`).includes(fold(query.trim())),
  );
  return (
    <div className="cash-variant book-variant book-register">
      <BookStatus demo={demo} />
      <section className="cash-card book-register-card">
        <header className="book-heading-row">
          <SectionTitle
            title="Registro de movimientos"
            detail="Busca por concepto, responsable o celular."
          />
          <RecordButton demo={demo} action={() => setEditing(true)} label="Nuevo movimiento" />
        </header>
        {editing && (
          <BookEditor
            demo={demo}
            onDone={() => {
              setEditing(false);
              setFilter("all");
              setQuery("");
            }}
            onCancel={() => setEditing(false)}
          />
        )}
        <div className="book-filters">
          <label className="book-search">
            <Search size={18} aria-hidden="true" />
            <Input
              type="search"
              aria-label="Buscar movimientos"
              placeholder="Buscar movimientos"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <div className="cash-filters" role="group" aria-label="Filtrar movimientos">
            {filters.map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={filter === key}
                onClick={() => setFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>
          <p className="book-results" role="status">
            {rows.length} de {demo.movements.length} movimientos
          </p>
        </div>
        {rows.length ? (
          <table className="book-table" aria-label="Movimientos de caja">
            <thead>
              <tr>
                <th scope="col">Hora</th>
                <th scope="col">Concepto</th>
                <th scope="col">Importe</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>
                    <time>{row.time}</time>
                  </td>
                  <td>
                    <strong>{row.reason}</strong>
                    <small>
                      {row.actor} · {row.device}
                    </small>
                    {row.pending && <LocalTag />}
                  </td>
                  <td>
                    <MovementAmount movement={row} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="cash-empty">
            {demo.movements.length
              ? "No hay movimientos que coincidan con la búsqueda."
              : "Todavía no hay movimientos en este turno."}
          </p>
        )}
      </section>
      <BookTools demo={demo} />
    </div>
  );
}
