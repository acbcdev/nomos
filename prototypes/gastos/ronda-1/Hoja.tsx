import { useState } from "react";
import { money } from "../../marco/demo";
import { when, type Purchase } from "../data";
import {
  Blocked,
  CloseButton,
  Days,
  Detail,
  Head,
  Modal,
  NewForm,
  RowBody,
  Strip,
  type VariantProps,
} from "../parts";

// Hoja: capture is a keypad sheet (same as Cobro), the page is a triage list with filters, a gasto opens in a
// dialog, and linking is its own task: «Compras sin gasto» goes purchase → gasto, instead of gasto → purchase.
const filters = [
  ["all", "Todos"],
  ["pending", "Por sincronizar"],
  ["noreceipt", "Sin comprobante"],
] as const;
type Filter = (typeof filters)[number][0];

export function Hoja({ g, perms, online }: VariantProps) {
  const [filter, setFilter] = useState<Filter>("all");
  const [sheet, setSheet] = useState(false);
  const [detail, setDetail] = useState<string | null>(null);
  const [linking, setLinking] = useState<Purchase | null>(null);
  if (!perms.write) return <Blocked />;

  const counts = {
    all: g.expenses.length,
    pending: g.pending.length,
    noreceipt: g.expenses.filter((x) => !x.receipt).length,
  };
  const shown = g.expenses.filter(
    (x) => filter === "all" || (filter === "pending" ? x.pending : !x.receipt),
  );
  const today = g.expenses.filter((x) => when(x.at).day === "Hoy");
  const open = g.expenses.find((x) => x.id === detail);
  const waiting = g.purchases.filter((p) => !g.expenses.some((x) => x.purchase === p.id));
  const candidates = [...g.unlinked].sort(
    (a, b) => Number(b.amount === linking?.amount) - Number(a.amount === linking?.amount),
  );

  return (
    <div className="n-page g-hoja">
      <Head>
        <button type="button" className="n-primary" onClick={() => setSheet(true)}>
          Nuevo gasto
        </button>
      </Head>
      <p className="i-summary">
        {today.length === 0 ? (
          "Hoy todavía no se registran gastos."
        ) : (
          <>
            <b>
              {today.length} {today.length === 1 ? "gasto" : "gastos"}
            </b>{" "}
            hoy por <b>{money(today.reduce((sum, x) => sum + x.amount, 0))}</b>
            {today.some((x) => !x.receipt) &&
              `; ${today.filter((x) => !x.receipt).length} sin comprobante`}
            .
          </>
        )}
      </p>
      <Strip g={g} online={online} />

      <section className="n-section" aria-labelledby="g-history">
        <header className="n-section-head">
          <h2 id="g-history">Historial</h2>
          <div className="n-filter" role="group" aria-label="Filtrar gastos">
            {filters.map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={filter === id}
                onClick={() => setFilter(id)}
              >
                {label} {id !== "all" && <span className="n-count">{counts[id]}</span>}
              </button>
            ))}
          </div>
        </header>
        <Days
          list={shown}
          empty={filter === "all" ? undefined : "Ningún gasto coincide con este filtro."}
          row={(x) => (
            <li key={x.id} data-new={x.at === "Ahora" || undefined}>
              <button type="button" className="g-row" onClick={() => setDetail(x.id)}>
                <RowBody x={x} />
              </button>
            </li>
          )}
        />
      </section>

      {perms.link && (
        <section className="n-section" aria-labelledby="g-purchases">
          <header className="n-section-head">
            <h2 id="g-purchases">Compras sin gasto</h2>
            <span className="n-count">{waiting.length}</span>
          </header>
          {waiting.length === 0 ? (
            <p className="i-empty">Todas las entradas de Inventario tienen su gasto.</p>
          ) : (
            <ul className="g-rows g-tasks">
              {waiting.map((p) => (
                <li key={p.id}>
                  <span className="g-what">
                    <b>
                      {p.item} · {p.qty}
                    </b>
                    <small>
                      {p.amount ? money(p.amount) : "Sin valor"} · {p.at}
                    </small>
                  </span>
                  {p.pending ? (
                    <span className="n-state" data-tone="warn">
                      Por sincronizar en Inventario
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="n-button"
                      disabled={!online}
                      onClick={() => setLinking(p)}
                    >
                      {online ? "Vincular con un gasto" : "Sin conexión"}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
          <p className="n-help">
            Vincula la entrada con el gasto que la pagó; no vuelve a contar importes ni caja.
          </p>
        </section>
      )}

      <Modal
        open={sheet}
        onClose={() => setSheet(false)}
        className="c-sheet g-sheet"
        label="Nuevo gasto"
      >
        <header className="c-sheet-head">
          <h2 className="g-side-title">Nuevo gasto</h2>
          <CloseButton onClick={() => setSheet(false)} />
        </header>
        <NewForm g={g} perms={perms} online={online} keypad onDone={() => setSheet(false)} />
      </Modal>

      <Modal open={!!open} onClose={() => setDetail(null)} label="Detalle del gasto">
        {open && (
          <>
            <div className="n-dialog-head">
              <div>
                <p className="n-eyebrow">{open.at}</p>
                <h2>{open.concept}</h2>
                <p className="n-amount g-big">{money(open.amount)}</p>
              </div>
              <CloseButton onClick={() => setDetail(null)} />
            </div>
            <Detail x={open} g={g} perms={perms} online={online} link={false} />
          </>
        )}
      </Modal>

      <Modal open={!!linking} onClose={() => setLinking(null)} label="Elegir gasto">
        {linking && (
          <>
            <div className="n-dialog-head">
              <div>
                <p className="n-eyebrow">Entrada de Inventario</p>
                <h2>
                  {linking.item} · {linking.qty}
                </h2>
                <p className="n-help">¿Qué gasto la pagó?</p>
              </div>
              <CloseButton onClick={() => setLinking(null)} />
            </div>
            {candidates.length === 0 ? (
              <p className="i-empty">No hay gastos sincronizados sin vincular.</p>
            ) : (
              <ul className="g-pick">
                {candidates.map((x) => (
                  <li key={x.id}>
                    <span>
                      <b>{x.concept}</b>
                      <small>
                        {money(x.amount)} · {x.at}
                      </small>
                    </span>
                    {x.amount === linking.amount && (
                      <span className="n-state" data-tone="ok">
                        Mismo valor
                      </span>
                    )}
                    <button
                      type="button"
                      className="n-button"
                      onClick={() => {
                        g.link(x.id, linking.id);
                        setLinking(null);
                      }}
                    >
                      Vincular
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </Modal>
    </div>
  );
}
