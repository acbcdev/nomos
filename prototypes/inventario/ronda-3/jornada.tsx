import { useState } from "react";
import { money } from "../../marco/demo";
import { byDay, DayList, entriesOf, isEntry, Saldos, SyncStrip, spentOf } from "../ledger";
import { Admin, Head, MoveDialog, type Request, type VariantProps } from "../parts";

// Jornada: one day at a time. A serif sentence says what the day was (entradas, lo gastado, ajustes);
// below it, that day's lines. Days are a strip you step through; what needs doing sits on the side.
export function Jornada({ stock, perms, online }: VariantProps) {
  const [admin, setAdmin] = useState(false);
  const [request, setRequest] = useState<Request>(null);
  const { items, out } = stock;
  const days = byDay(entriesOf(items));
  const [picked, setPicked] = useState<string>();
  const day = days.find(([label]) => label === picked) ?? days[days.length - 1];
  const [label, list] = day ?? ["Hoy", []];
  const ins = list.filter(isEntry).length;
  const adjusts = list.length - ins;
  const spent = spentOf(list);
  const n = (count: number, one: string, many: string) => (
    <b>
      {count} {count === 1 ? one : many}
    </b>
  );

  if (admin)
    return (
      <div className="n-page">
        <Admin onBack={() => setAdmin(false)} />
      </div>
    );
  return (
    <div className="n-page">
      <Head perms={perms} admin={() => setAdmin(true)}>
        {perms.adjust && (
          <button type="button" className="n-button" onClick={() => setRequest({ mode: "adjust" })}>
            Ajustar
          </button>
        )}
        {perms.write && (
          <button type="button" className="n-primary" onClick={() => setRequest({ mode: "entry" })}>
            Registrar entrada
          </button>
        )}
      </Head>

      <div className="d-split">
        <div>
          <div className="n-filter d-days" role="group" aria-label="Día">
            {days.map(([name]) => (
              <button
                key={name}
                type="button"
                aria-pressed={name === label}
                onClick={() => setPicked(name)}
              >
                {name}
              </button>
            ))}
          </div>
          <p className="i-summary d-summary">
            {label}:{" "}
            {ins ? (
              <>
                {n(ins, "entrada", "entradas")}
                {spent ? (
                  <>
                    {" "}
                    por <b>{money(spent)}</b>
                  </>
                ) : null}
              </>
            ) : (
              "sin entradas"
            )}
            {" y "}
            {adjusts ? n(adjusts, "ajuste", "ajustes") : "ningún ajuste"}.
          </p>
          <DayList
            entries={list}
            stock={stock}
            online={online}
            empty="Este día no tuvo movimientos."
          />
        </div>

        <aside className="i-side" aria-label="Pendientes">
          <p className="n-eyebrow">Por reponer</p>
          {out.length === 0 ? (
            <p className="n-help">No hay artículos agotados.</p>
          ) : (
            <ul className="d-todo">
              {out.map((item) => (
                <li key={item.id}>
                  <span>{item.name}</span>
                  {perms.write && (
                    <button
                      type="button"
                      className="n-button"
                      aria-label={`Reponer ${item.name}`}
                      onClick={() => setRequest({ mode: "entry", item })}
                    >
                      Reponer
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
          <SyncStrip stock={stock} online={online} />
          <Saldos items={items} />
        </aside>
      </div>
      <MoveDialog
        request={request}
        onClose={() => setRequest(null)}
        stock={stock}
        online={online}
      />
    </div>
  );
}
