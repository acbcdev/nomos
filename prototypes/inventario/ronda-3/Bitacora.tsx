import { useState } from "react";
import { byDay, DayList, entriesOf, SyncStrip } from "../ledger";
import {
  AdjustForm,
  Admin,
  EntryForm,
  Head,
  needAdjust,
  needWrite,
  type VariantProps,
} from "../parts";

// Bitácora: no dialog. The composer is always on top of the feed; what you register lands as the first line
// right below it. Out-of-stock chips preselect the article.
export function Bitacora({ stock, perms, online }: VariantProps) {
  const [admin, setAdmin] = useState(false);
  const [tab, setTab] = useState<"entry" | "adjust">("entry");
  const [start, setStart] = useState<string>();
  const { items, out } = stock;

  if (admin)
    return (
      <div className="n-page">
        <Admin onBack={() => setAdmin(false)} />
      </div>
    );
  return (
    <div className="n-page">
      <Head perms={perms} admin={() => setAdmin(true)} />

      <section className="d-composer" aria-label="Registrar">
        {perms.write ? (
          <>
            <div className="d-composer-top">
              <div className="n-filter" role="group" aria-label="Qué registrar">
                <button
                  type="button"
                  aria-pressed={tab === "entry"}
                  onClick={() => setTab("entry")}
                >
                  Entrada
                </button>
                {perms.adjust && (
                  <button
                    type="button"
                    aria-pressed={tab === "adjust"}
                    onClick={() => setTab("adjust")}
                  >
                    Ajuste
                  </button>
                )}
              </div>
              {tab === "entry" && out.length > 0 && (
                <ul className="d-quick" aria-label="Por reponer">
                  {out.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        className="d-chip"
                        aria-pressed={start === item.id}
                        onClick={() => setStart(item.id)}
                      >
                        {item.name}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {tab === "entry" ? (
              <EntryForm key={start} stock={stock} online={online} start={start} />
            ) : (
              <AdjustForm stock={stock} online={online} />
            )}
            {!perms.adjust && <p className="n-help">{needAdjust}</p>}
          </>
        ) : (
          <p className="n-help">{needWrite} Puedes consultar los movimientos.</p>
        )}
      </section>

      <SyncStrip stock={stock} online={online} />
      {byDay(entriesOf(items))
        .reverse()
        .map(([day, list]) => (
          <section key={day} className="d-day" aria-label={day}>
            <h2>
              {day} <span className="n-count">{list.length}</span>
            </h2>
            <DayList entries={list} stock={stock} online={online} />
          </section>
        ))}
    </div>
  );
}
