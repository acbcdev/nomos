import { useState, type ReactNode } from "react";
import type { Frame } from "../marco/ui";
import { Link } from "../marco/ui";
import { PanelHome } from "../inicio/Homes";
import { GestionSummary } from "../inicio/Gestion";
import type { Salon } from "../inicio/salon";
import { CajaBody } from "../caja/parts";
import type { Caja } from "../caja/caja";
import { groupOf, here, permName, type Case, type Revision } from "./data";
import {
  AlertsWithCases,
  AlertsWithLink,
  Decide,
  DoneList,
  Facts,
  NoAccess,
  OfflineLine,
  Tag,
} from "./parts";

export type Ctx = {
  frame: Frame;
  rev: Revision;
  salon: Salon;
  caja: Caja;
  page: boolean;
  openPage: () => void;
};

const cajaState = (caja: Caja) =>
  caja.register
    ? `abierta desde las ${caja.register.openedAt}`
    : caja.closed
      ? "cerrada"
      : "por abrir";

// The decided Caja card (idle state of Inicio's right column), plus the way into the cases that hold its close.
function cajaCard(caja: Caja, rev: Revision, onReview: () => void) {
  const n = rev.visible.length;
  const holds = !!caja.register && rev.blocking > 0;
  // Always there while cases remain, so a closed case can be reopened from the column's resting state.
  const line = n > 0 && (
    <p className="rv-hold n-state" data-tone={holds ? "warn" : undefined}>
      {holds
        ? `El cierre${rev.multi ? ` de ${here}` : ""} espera ${rev.blocking === 1 ? "una revisión" : `${rev.blocking} revisiones`}${n > rev.blocking ? ` de ${n}` : ""}.`
        : `${n === 1 ? "Un caso" : `${n} casos`} por revisar.`}{" "}
      <button className="rv-link" onClick={onReview}>
        {rev.canReview ? "Revisar" : "Ver"}
      </button>
      {!rev.canReview && <span> Resolver requiere «{permName.review}».</span>}
    </p>
  );
  if (!caja.canSee) return line && <section className="k-card">{line}</section>;
  return (
    <section className="k-card" aria-label="Caja">
      <p className="n-eyebrow">
        {rev.multi ? here : "Caja"} · {cajaState(caja)}
      </p>
      {/* Up top, so the way in is seen before the ledger, not after it. */}
      {line}
      <CajaBody caja={caja} compact narrow />
    </section>
  );
}

function CaseBody({
  c,
  rev,
  big,
  submitLabel,
  onResolved,
}: {
  c: Case;
  rev: Revision;
  big?: boolean;
  submitLabel?: string;
  onResolved?: () => void;
}) {
  return (
    <>
      <Tag c={c} />
      <h2 className="rv-title">{c.title}</h2>
      <p className="rv-question">{c.question}</p>
      <p className="n-help">{c.why}</p>
      <Facts c={c} />
      <Decide
        key={c.id}
        c={c}
        rev={rev}
        big={big}
        submitLabel={submitLabel}
        onResolved={onResolved}
      />
    </>
  );
}

function PageHead({ frame }: { frame: Frame }) {
  return (
    <header className="n-head">
      <p className="n-eyebrow">
        <Link frame={frame} to="inicio" className="rv-back">
          Inicio
        </Link>{" "}
        › Por revisar
      </p>
      <h1>Por revisar</h1>
      <p className="n-lede">
        Lo que el sistema no puede decidir solo. Cada decisión pide un motivo y queda en el
        historial con tu nombre.
      </p>
    </header>
  );
}

function Empty({ frame, rev }: { frame: Frame; rev: Revision }) {
  return (
    <div className="rv-empty">
      <p className="rv-question">Nada por revisar.</p>
      <p className="n-help">
        {rev.canReview
          ? "Los cobros, las horas y los cierres están conciliados."
          : "No hay cierres incompletos."}{" "}
        <Link frame={frame} to="inicio" className="rv-link">
          Volver a Inicio
        </Link>
      </p>
    </div>
  );
}

// The opened case can render away from the row that was tapped (above it in the column, or below the
// list when narrow); bring its top into view only when it isn't there already.
function reveal(selector: string) {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  requestAnimationFrame(() => {
    const el = document.querySelector(selector);
    const top = el?.getBoundingClientRect().top ?? 0;
    if (el && (top < 0 || top > innerHeight * 0.6))
      el.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
  });
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

// Panel: priority list on the left, the chosen case and its decision fixed on the right (as in Encargos).
function PanelPage({ frame, rev }: { frame: Frame; rev: Revision }) {
  const [tab, setTab] = useState<"pending" | "done">("pending");
  const [openId, setOpenId] = useState<string | null>(null);
  const open = rev.visible.find(({ id }) => id === openId) ?? rev.visible[0];
  const groups = [...new Set(rev.visible.map(groupOf))];
  return (
    <div className="n-page rv-page">
      <PageHead frame={frame} />
      {!rev.canSee ? (
        <NoAccess frame={frame} />
      ) : (
        <>
          <OfflineLine rev={rev} />
          <div className="rv-split">
            <section className="n-section" aria-labelledby="rv-cases">
              <header className="n-section-head">
                <h2 id="rv-cases">Casos</h2>
                {rev.canReview && (
                  <div className="n-filter" role="group" aria-label="Estado">
                    <button aria-pressed={tab === "pending"} onClick={() => setTab("pending")}>
                      Pendientes {rev.visible.length}
                    </button>
                    <button aria-pressed={tab === "done"} onClick={() => setTab("done")}>
                      Resueltos {rev.done.length}
                    </button>
                  </div>
                )}
              </header>
              {tab === "done" ? (
                <DoneList rev={rev} />
              ) : rev.visible.length === 0 ? (
                <Empty frame={frame} rev={rev} />
              ) : (
                groups.map((g) => (
                  <div key={g} className="rv-group">
                    <p className="rv-group-title">{g}</p>
                    <ul className="rv-list">
                      {rev.visible
                        .filter((c) => groupOf(c) === g)
                        .map((c) => (
                          <li key={c.id}>
                            <button
                              className="rv-row"
                              aria-pressed={open?.id === c.id}
                              onClick={() => {
                                setOpenId(c.id);
                                reveal(".rv-detail");
                              }}
                            >
                              <Tag c={c} />
                              <span className="rv-row-title">{c.title}</span>
                              <span className="rv-row-q">{c.question}</span>
                            </button>
                          </li>
                        ))}
                    </ul>
                  </div>
                ))
              )}
            </section>
            {tab === "pending" && open && (
              <aside className="rv-detail" aria-label="Caso">
                <CaseBody c={open} rev={rev} />
              </aside>
            )}
          </div>
        </>
      )}
    </div>
  );
}

// Cola: one case at a time, full width, resolve → next. The question leads; the list is a progress line.
function ColaPage({ frame, rev }: { frame: Frame; rev: Revision }) {
  const [index, setIndex] = useState(0);
  const n = rev.visible.length;
  const i = index >= n ? 0 : index;
  const c = rev.visible[i];
  return (
    <div className="n-page rv-page rv-cola">
      <PageHead frame={frame} />
      {!rev.canSee ? (
        <NoAccess frame={frame} />
      ) : (
        <>
          <OfflineLine rev={rev} />
          {!c ? (
            <div className="rv-finished rv-in">
              <p className="rv-question">Todo revisado.</p>
              <p className="n-help">
                {rev.done.length
                  ? "Las decisiones quedaron en el historial con su motivo. La caja ya puede cerrarse."
                  : "No hay casos pendientes."}{" "}
                <Link frame={frame} to="inicio" className="rv-link">
                  Volver a Inicio
                </Link>
              </p>
            </div>
          ) : (
            <>
              <nav className="rv-progress" aria-label="Casos">
                <p>
                  Caso {i + 1} de {n}
                  {rev.blocking > 0 &&
                    rev.canReview &&
                    ` · ${plural(rev.blocking, "bloquea", "bloquean")} el cierre`}
                </p>
                <ol>
                  {rev.visible.map((v, j) => (
                    <li key={v.id}>
                      <button
                        aria-label={`${v.title}: ${v.question}`}
                        aria-current={j === i || undefined}
                        data-tone={v.blocks ? "warn" : "info"}
                        onClick={() => setIndex(j)}
                      />
                    </li>
                  ))}
                </ol>
                {n > 1 && (
                  <button className="n-button" onClick={() => setIndex((i + 1) % n)}>
                    Saltar
                  </button>
                )}
              </nav>
              <article key={c.id} className="rv-case rv-in">
                <CaseBody
                  c={c}
                  rev={rev}
                  big
                  submitLabel={n > 1 ? "Resolver y seguir" : "Resolver"}
                  onResolved={() => setIndex(i)}
                />
              </article>
            </>
          )}
          {rev.canReview && rev.done.length > 0 && (
            <details className="rv-history">
              <summary>Resueltos · {rev.done.length}</summary>
              <DoneList rev={rev} />
            </details>
          )}
        </>
      )}
    </div>
  );
}

// Inicio for Panel and Cola: Por atender gets one row that opens the page.
function LinkedHome({ frame, rev, salon, caja, openPage }: Ctx) {
  return (
    <PanelHome
      frame={frame}
      salon={salon}
      idle={cajaCard(caja, rev, openPage)}
      side={<AlertsWithLink frame={frame} rev={rev} onOpen={openPage} />}
      below={<GestionSummary frame={frame} />}
    />
  );
}

// En contexto: no page. The cases are rows of Por atender and open in the right column, like a mesa.
function ContextHome({ frame, rev, salon, caja }: Ctx) {
  // ponytail: starts with the first case open so flipping to this variant shows its difference.
  const [openId, setOpenId] = useState<string | null>(() => rev.visible[0]?.id ?? null);
  // A mesa or a direct sale takes the column, as it does over Caja.
  const busy = !!salon.selected || !!salon.draft;
  const open = busy ? undefined : rev.visible.find(({ id }) => id === openId);

  function pick(id: string | null) {
    salon.select(null);
    salon.cancelDraft();
    setOpenId(id === openId ? null : id);
    if (id && id !== openId) reveal(".rv-sheet");
  }
  function next() {
    const at = rev.visible.findIndex(({ id }) => id === openId);
    setOpenId((rev.visible[at + 1] ?? rev.visible[at - 1])?.id ?? null);
  }

  const sheet: ReactNode = open && (
    <section className="h-detail rv-sheet rv-in" key={open.id} aria-label="Caso por revisar">
      <header className="rv-sheet-head">
        <p className="n-eyebrow">
          Por revisar · {rev.visible.indexOf(open) + 1} de {rev.visible.length}
        </p>
        <button className="rv-link" onClick={() => setOpenId(null)}>
          Cerrar
        </button>
      </header>
      <OfflineLine rev={rev} />
      <CaseBody
        c={open}
        rev={rev}
        submitLabel={rev.visible.length > 1 ? "Resolver y seguir" : "Resolver"}
        onResolved={next}
      />
    </section>
  );
  return (
    <PanelHome
      frame={frame}
      salon={salon}
      idle={
        sheet ||
        cajaCard(caja, rev, () =>
          pick((rev.held.find((c) => rev.visible.includes(c)) ?? rev.visible[0])?.id ?? null),
        )
      }
      side={<AlertsWithCases frame={frame} rev={rev} openId={openId} onOpen={pick} />}
      below={<GestionSummary frame={frame} />}
    />
  );
}

export const variants: { name: string; render: (ctx: Ctx) => ReactNode }[] = [
  {
    name: "Panel",
    render: (ctx) =>
      ctx.page ? <PanelPage frame={ctx.frame} rev={ctx.rev} /> : <LinkedHome {...ctx} />,
  },
  {
    name: "Cola",
    render: (ctx) =>
      ctx.page ? <ColaPage frame={ctx.frame} rev={ctx.rev} /> : <LinkedHome {...ctx} />,
  },
  { name: "En contexto", render: (ctx) => <ContextHome {...ctx} /> },
];
