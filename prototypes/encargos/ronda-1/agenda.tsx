import { money } from "../marco/demo";
import {
  Advance,
  Client,
  dayLong,
  dayNum,
  dayShort,
  isoDay,
  Note,
  Products,
  SaveBar,
  slotLabel,
  NOW,
  TODAY,
  useDraft,
  when,
  type CreateProps,
  type Encargo,
} from "../parts";

// Agenda: the day leads. See how loaded each day is before promising a time.
const days = Array.from({ length: 14 }, (_, i) => isoDay(10 + i));
const slots = Array.from({ length: 12 }, (_, i) => `${String(7 + i).padStart(2, "0")}:00`);
const plural = (n: number) => (n === 1 ? "1 encargo" : `${n} encargos`);

export function Agenda({ list, ...props }: CreateProps & { list: Encargo[] }) {
  const draft = useDraft();
  const { d, patch } = draft;
  const on = (iso: string) => list.filter((e) => e.date === iso);
  const picked = on(d.date);
  return (
    <div className="e-agenda">
      <section className="n-section" aria-labelledby="a-when">
        <header className="n-section-head">
          <h2 id="a-when">Cuándo</h2>
          <p className="n-count">Diciembre</p>
        </header>
        <div className="e-days" role="group" aria-label="Día de entrega">
          {days.map((iso) => {
            const n = on(iso).length;
            return (
              <button
                key={iso}
                className="e-day"
                aria-pressed={d.date === iso}
                data-today={iso === TODAY || undefined}
                onClick={() => patch({ date: iso })}
              >
                <small>{iso === TODAY ? "hoy" : dayShort(iso)}</small>
                <b>{dayNum(iso)}</b>
                <span className="e-dots" data-busy={n > 1 || undefined} aria-hidden="true">
                  {Array.from({ length: Math.min(n, 3) }, (_, i) => (
                    <i key={i} />
                  ))}
                </span>
                <span className="n-sr">{n ? plural(n) : "libre"}</span>
              </button>
            );
          })}
        </div>
        {d.date ? (
          <div className="e-day-detail">
            <p className="e-day-title">
              {dayLong(d.date)}
              <small>{picked.length ? plural(picked.length) : "Día libre"}</small>
            </p>
            {picked.length > 0 && (
              <ul className="e-day-list">
                {picked.map((e) => (
                  <li key={e.code}>
                    <span className="h-when">{slotLabel(e.time)}</span>
                    <span>{e.what}</span>
                    <span className="n-amount">{money(e.total)}</span>
                  </li>
                ))}
              </ul>
            )}
            <div className="e-slots" role="group" aria-label="Hora de entrega">
              {slots.map((time) => {
                const taken = picked.filter((e) => e.time === time).length;
                const gone = d.date === TODAY && time <= NOW;
                return (
                  <button
                    key={time}
                    className="e-slot"
                    disabled={gone}
                    aria-pressed={d.time === time}
                    onClick={() => patch({ time })}
                  >
                    {slotLabel(time)}
                    {taken > 0 && <small>ya hay {taken}</small>}
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <p className="h-empty">Elige un día para ver qué hay ese día y escoger la hora.</p>
        )}
        {d.date && d.time && (
          <p className="n-help">
            Entrega: <b>{when(d.date, d.time)}</b>
          </p>
        )}
      </section>
      <div className="e-form">
        <fieldset className="n-field">
          <legend>Cliente</legend>
          <Client draft={draft} />
        </fieldset>
        <fieldset className="n-field">
          <legend>Productos</legend>
          <Products draft={draft} />
          <Note draft={draft} />
        </fieldset>
        <fieldset className="n-field">
          <legend>Anticipo</legend>
          <Advance draft={draft} />
        </fieldset>
        <SaveBar draft={draft} {...props} />
      </div>
    </div>
  );
}
