import { useEffect, useRef, useState, type ReactNode } from "react";
import { Paperclip } from "lucide-react";
import { money } from "../../marco/demo";
import type { Frame } from "../../marco/ui";
import { Shell } from "../../inicio/Shell";
import { homes } from "../../inicio/Homes";
import { navAreas } from "../../inicio/salon";
import type { Start } from "../data";
import { ready, type Import, type Row } from "../importer";
import { Later, RegisterForm, Running, Ticket } from "../parts";
import { Failed, Photo, Reading, RowFields, Sources, leftOut } from "../sources";

export type VariantProps = { s: Start; im: Import; frame: Frame; mount: number };
const nav = navAreas.filter(
  ({ id }) => id === "inicio" || id === "mesas" || id === "configuracion",
);

function App({ frame, mount, children }: { frame: Frame; mount: number; children: ReactNode }) {
  const { Home, Plan } = homes[0];
  return (
    <Shell
      frame={frame}
      mount={mount}
      Home={Home}
      Plan={Plan}
      nav={nav}
      pages={{ inicio: children, mesas: children }}
    />
  );
}

// After approving: open the register, then the first ticket.
function Sell({ s }: { s: Start }) {
  return s.opening === null ? (
    <div className="p-panel">
      <h2>Abre la caja</h2>
      <RegisterForm s={s} />
    </div>
  ) : (
    <Ticket s={s} />
  );
}

function Selling({ s }: { s: Start }) {
  return (
    <div className="p-split">
      <div>
        <header className="n-head">
          <p className="n-eyebrow">Café Laurel</p>
          <h1>Salón</h1>
          <p className="n-lede">
            {s.products.length} productos{s.tables ? ` y ${s.tables} mesas` : ""} creados.
          </p>
        </header>
        <Running s={s} onSell={() => {}} />
        <Later s={s} />
      </div>
      <aside>
        <Sell s={s} />
      </aside>
    </div>
  );
}

function TablesLine({ im }: { im: Import }) {
  return (
    <label className="q-tables">
      <span>Mesas vistas en la foto del salón</span>
      <input
        className="i-in"
        type="number"
        min={0}
        max={40}
        value={im.tables}
        onChange={(e) => im.setTables(Math.min(40, Math.max(0, +e.target.value)))}
      />
    </label>
  );
}

const cta = (im: Import) =>
  `Crear ${im.good.length} productos${im.tables ? ` y ${im.tables} mesas` : ""}`;

/* 1 · Al lado: outside the app. Source and proposal side by side; a row lights up its line. */
export function AlLado({ s, im, frame, mount }: VariantProps) {
  const [mark, setMark] = useState<string | null>("cho");
  const [inside, setInside] = useState(false);
  if (inside)
    return (
      <App frame={frame} mount={mount}>
        <Selling s={s} />
      </App>
    );
  const manual = () => (s.products.length ? setInside(true) : im.restart());
  const order = [...im.rows].sort((a, b) => Number(!!b.doubt) - Number(!!a.doubt));
  return (
    <main className="p-guide" data-wide={im.phase === "draft" || undefined}>
      <header className="p-guide-top">
        <p className="s-wordmark">Nomos</p>
        <button className="n-button" onClick={() => setInside(true)}>
          Saltar
        </button>
      </header>
      <div className="p-guide-body" key={im.phase}>
        {im.phase === "empty" && (
          <>
            <h1>Muéstranos lo que vendes</h1>
            <p className="n-lede">Lo ordenamos y tú lo revisas antes de guardar.</p>
            <Sources im={im} s={s} onManual={() => setInside(true)} />
          </>
        )}
        {im.phase === "reading" && <Reading />}
        {im.phase === "failed" && <Failed im={im} onManual={manual} />}
        {im.phase === "draft" && (
          <>
            <h1>Revisa antes de guardar</h1>
            <div className="q-side">
              <Photo mark={mark} />
              <div className="p-stack">
                {order.map((r) => (
                  <div key={r.id} onPointerEnter={() => setMark(r.id)}>
                    <RowFields im={im} row={r} onFocus={() => setMark(r.id)} />
                  </div>
                ))}
                <TablesLine im={im} />
              </div>
            </div>
            <div className="q-bar">
              <p className="n-help">{leftOut(im) || "Todo listo para guardar."}</p>
              <button className="n-button" onClick={im.restart}>
                Descartar
              </button>
              <button className="n-primary" disabled={!im.online} onClick={im.approve}>
                {cta(im)}
              </button>
            </div>
          </>
        )}
        {im.phase === "done" && (
          <>
            <h1>Listo para vender</h1>
            <p className="n-lede">
              {s.products.length} productos{s.tables ? ` y ${s.tables} mesas` : ""} creados.
            </p>
            {s.opening === null ? (
              <RegisterForm s={s} label="Abrir caja" onDone={() => setInside(true)} />
            ) : (
              <button className="n-primary p-wide" onClick={() => setInside(true)}>
                Hacer la primera venta
              </button>
            )}
          </>
        )}
      </div>
    </main>
  );
}

/* 2 · Chat: the agent asks one doubt at a time; the proposal is a card you approve. */
function Says({ me, children }: { me?: boolean; children: ReactNode }) {
  return (
    <li className="q-say" data-me={me || undefined}>
      {children}
    </li>
  );
}

export function Chat({ s, im, frame, mount }: VariantProps) {
  const end = useRef<HTMLDivElement>(null);
  const [price, setPrice] = useState("");
  const doubt = im.rows.find((r) => r.doubt);
  const [asked] = useState(() => im.rows.filter((r) => r.doubt).map((r) => r.id));
  const answered = asked
    .map((id) => im.rows.find((r) => r.id === id))
    .filter((r): r is Row => !!r && !r.doubt);
  const [skipped, setSkipped] = useState<string[]>([]);
  const open = im.rows.find((r) => r.doubt && !skipped.includes(r.id));
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [im.phase, answered.length, skipped.length, s.opening]);
  const read = im.phase === "draft" || im.phase === "done";
  return (
    <App frame={frame} mount={mount}>
      <div className="p-split">
        <div className="q-chat">
          <ol aria-live="polite">
            <Says>
              Mándame fotos de tu carta, una lista o lo que tengas. Yo lo ordeno y tú apruebas.
            </Says>
            {im.phase !== "empty" && (
              <Says me>
                <Photo />
              </Says>
            )}
            {im.phase === "reading" && <Says>Leyendo la foto…</Says>}
            {im.phase === "failed" && (
              <Says>No pude leerla: está borrosa. ¿Me mandas otra? No creé nada.</Says>
            )}
            {read && (
              <Says>
                Encontré {im.rows.length} productos y {im.tables} mesas.
                {doubt || answered.length ? " Tengo dudas con algunos." : ""}
              </Says>
            )}
            {read &&
              answered.map((r) => (
                <Says me key={r.id}>
                  {r.name}: {r.byAmount ? "por importe" : money(r.price)}
                </Says>
              ))}
            {im.phase === "draft" && open && (
              <Says>
                <strong>{open.name}</strong>: {open.doubt!.why.toLowerCase()}. ¿Cuánto vale?
                <span className="p-actions">
                  {open.doubt!.options?.map((v) => (
                    <button
                      key={v}
                      className="n-button"
                      onClick={() => im.set(open.id, { price: v })}
                    >
                      {money(v)}
                    </button>
                  ))}
                  <button className="n-button" onClick={() => setSkipped((x) => [...x, open.id])}>
                    Después
                  </button>
                </span>
              </Says>
            )}
            {im.phase === "draft" && !open && (
              <Says>
                <ul className="q-card">
                  {im.good.map((r) => (
                    <li key={r.id}>
                      {r.name}
                      <span className="n-amount">
                        {r.byAmount ? "Por importe" : money(r.price)}
                      </span>
                    </li>
                  ))}
                </ul>
                {leftOut(im) && <p className="n-help">{leftOut(im)}</p>}
                <button className="n-primary p-wide" disabled={!im.online} onClick={im.approve}>
                  Aprobar: {cta(im).toLowerCase()}
                </button>
              </Says>
            )}
            {im.phase === "done" && (
              <Says>
                Creados {s.products.length} productos{s.tables ? ` y ${s.tables} mesas` : ""}.
                {s.opening === null
                  ? " Para vender falta abrir la caja: está a la derecha."
                  : " Caja abierta. Haz tu primera venta."}
              </Says>
            )}
          </ol>
          <div ref={end} />
          <form
            className="q-composer"
            onSubmit={(e) => {
              e.preventDefault();
              if (open && price) {
                im.set(open.id, { price: Number(price.replace(/\D/g, "")) });
                setPrice("");
              } else if (im.phase === "empty" || im.phase === "failed") im.read();
            }}
          >
            <button
              type="button"
              className="n-icon"
              aria-label="Adjuntar foto"
              disabled={!im.online}
              onClick={im.read}
            >
              <Paperclip size={18} aria-hidden="true" />
            </button>
            <input
              className="i-in"
              aria-label="Mensaje"
              disabled={!im.online}
              placeholder={
                !im.online
                  ? "Sin conexión el agente no puede leer"
                  : open && read
                    ? `Precio de ${open.name}`
                    : "Escribe o pega tu lista"
              }
              value={price}
              onChange={(e) => setPrice(e.target.value)}
            />
            <button className="n-primary" disabled={!im.online}>
              Enviar
            </button>
          </form>
        </div>
        <aside>{im.phase === "done" && <Sell s={s} />}</aside>
      </div>
    </App>
  );
}

/* 3 · En su sitio: no review screen. The app appears already filled, as a draft you fix in place. */
export function EnSuSitio({ s, im, frame, mount }: VariantProps) {
  const [picked, setPicked] = useState<string | null>("cho");
  const [manual, setManual] = useState(false);
  const row = im.rows.find((r) => r.id === picked);
  if (manual || (im.phase === "done" && s.sales.length))
    return (
      <App frame={frame} mount={mount}>
        <Selling s={s} />
      </App>
    );
  const draft = im.phase === "draft";
  const done = im.phase === "done";
  return (
    <App frame={frame} mount={mount}>
      <div className="p-split">
        <div>
          <header className="n-head">
            <p className="n-eyebrow">Café Laurel</p>
            <h1>{draft ? "Tu negocio, en borrador" : done ? "Salón" : "Empecemos"}</h1>
            <p className="n-lede">
              {draft
                ? "Nada se guarda hasta publicar. Toca lo que esté mal."
                : done
                  ? "Toca un producto para venderlo."
                  : "Manda lo que tengas y tu negocio aparece armado."}
            </p>
          </header>
          {im.phase === "empty" && <Sources im={im} s={s} onManual={() => setManual(true)} />}
          {im.phase === "reading" && <Reading />}
          {im.phase === "failed" && <Failed im={im} onManual={im.restart} />}
          {(draft || done) && (
            <>
              <ul className="q-grid" data-draft={draft || undefined} aria-label="Productos">
                {(draft ? im.rows : im.good).map((r) => (
                  <li key={r.id}>
                    <button
                      aria-pressed={draft && picked === r.id}
                      data-doubt={!ready(r) || undefined}
                      onClick={() =>
                        draft ? setPicked(r.id) : !r.byAmount && s.add(r.name, r.price)
                      }
                    >
                      {r.name}
                      <small>
                        {r.byAmount
                          ? "Por importe"
                          : r.price
                            ? money(r.price)
                            : (r.doubt?.why ?? "Sin precio")}
                      </small>
                    </button>
                  </li>
                ))}
              </ul>
              {!!im.tables && (
                <ul className="p-tables q-floor" aria-label="Mesas">
                  {Array.from({ length: im.tables }, (_, i) => (
                    <li key={i}>{String(i + 1).padStart(2, "0")}</li>
                  ))}
                </ul>
              )}
              {draft && (
                <div className="q-bar">
                  <p className="n-help">{leftOut(im) || "Todo listo."}</p>
                  <button className="n-button" onClick={im.restart}>
                    Descartar
                  </button>
                  <button className="n-primary" disabled={!im.online} onClick={im.approve}>
                    Publicar {im.good.length} productos
                  </button>
                </div>
              )}
            </>
          )}
        </div>
        <aside className="p-panel">
          {draft && row && (
            <>
              <h2>{row.name || "Sin nombre"}</h2>
              <RowFields im={im} row={row} />
              <button className="p-back" onClick={() => im.drop(row.id)}>
                No es un producto
              </button>
              <Photo mark={row.id} />
              <TablesLine im={im} />
            </>
          )}
          {done && <Sell s={s} />}
        </aside>
      </div>
    </App>
  );
}

export const variants = [
  { name: "Al lado", View: AlLado },
  { name: "Chat", View: Chat },
  { name: "En su sitio", View: EnSuSitio },
];
