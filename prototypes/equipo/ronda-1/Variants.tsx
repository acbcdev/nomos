import { useState } from "react";
import { count, groups, label, effect, type Equipo, type Person } from "./data";
import {
  Avatar,
  Blocked,
  Head,
  InviteForm,
  OfflineStrip,
  PermGroups,
  PermSummary,
  PersonState,
  PresetBar,
  type PageProps,
} from "./parts";

function PersonEditor({ eq, p }: { eq: Equipo; p: Person }) {
  const removeWhy = eq.lockReason(p, "team.manage");
  return (
    <div className="e-editor">
      <PresetBar disabled={!eq.online} onPick={(perms) => eq.setPerms(p.id, perms)} />
      <PermGroups
        perms={p.perms}
        lock={(id) => eq.lockReason(p, id)}
        onToggle={(id, on) => eq.setPerm(p.id, id, on)}
      />
      <div className="e-editor-actions">
        {p.pending && (
          <button className="n-button" disabled={!eq.online} onClick={() => eq.resend(p.id)}>
            Reenviar invitación
          </button>
        )}
        <button
          className="n-button e-danger"
          disabled={!!removeWhy}
          title={removeWhy}
          onClick={() => eq.remove(p.id)}
        >
          {p.pending ? "Cancelar invitación" : "Quitar acceso"}
        </button>
        {removeWhy && eq.online && <span className="n-help">{removeWhy}</span>}
      </div>
    </div>
  );
}

// ---- 1. Lista: one row per person, the editor opens in place ----
function Lista({ eq, frame, canManage }: PageProps) {
  const [open, setOpen] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);
  if (!canManage) return <Blocked frame={frame} />;
  return (
    <div className="n-page">
      <Head>
        <button
          className="n-primary"
          onClick={() => setInviting((v) => !v)}
          aria-expanded={inviting}
        >
          Invitar persona
        </button>
      </Head>
      <OfflineStrip eq={eq} />
      {inviting && (
        <section className="n-section e-card" aria-label="Invitar persona">
          <InviteForm eq={eq} onDone={() => setInviting(false)} />
        </section>
      )}
      <section className="n-section" aria-labelledby="e-people">
        <header className="n-section-head">
          <h2 id="e-people">Personas</h2>
          <span className="n-count">{eq.people.length}</span>
        </header>
        <ul className="e-list">
          {eq.people.map((p) => {
            const isOpen = open === p.id;
            return (
              <li key={p.id} data-open={isOpen}>
                <button
                  className="e-row e-person"
                  aria-expanded={isOpen}
                  onClick={() => setOpen(isOpen ? null : p.id)}
                >
                  <Avatar p={p} />
                  <span className="e-who">
                    <strong>
                      {p.name ?? p.contact}
                      {p.me && <em>Tú</em>}
                    </strong>
                    <small>{p.name ? p.contact : "Aún no ha entrado"}</small>
                  </span>
                  <PersonState p={p} />
                  <span className="e-sum">
                    <PermSummary p={p} />
                  </span>
                </button>
                {isOpen && <PersonEditor eq={eq} p={p} />}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

// ---- 2. Panel: people left, one fixed panel right (never empty: opens on «Invitar») ----
function Panel({ eq, frame, canManage }: PageProps) {
  const [sel, setSel] = useState<string | null>(null);
  if (!canManage) return <Blocked frame={frame} />;
  const p = eq.people.find((x) => x.id === sel);
  const mine = p ? eq.devices.filter((d) => d.holders.includes(p.id)) : [];
  return (
    <div className="n-page">
      <Head />
      <OfflineStrip eq={eq} />
      <div className="e-split">
        <section aria-labelledby="e-people">
          <header className="n-section-head">
            <h2 id="e-people">Personas</h2>
            <span className="n-count">{eq.people.length}</span>
            <button className="n-button e-new" aria-pressed={!p} onClick={() => setSel(null)}>
              Invitar
            </button>
          </header>
          <ul className="e-list">
            {eq.people.map((x) => (
              <li key={x.id}>
                <button
                  className="e-row e-person e-compact"
                  aria-current={sel === x.id}
                  onClick={() => setSel(x.id)}
                >
                  <Avatar p={x} />
                  <span className="e-who">
                    <strong>
                      {x.name ?? x.contact}
                      {x.me && <em>Tú</em>}
                    </strong>
                    <small>{x.pending ? `Pendiente · ${x.pending}` : <PermSummary p={x} />}</small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
        <aside className="e-pane" aria-live="polite">
          {p ? (
            <>
              <header className="e-pane-head">
                <Avatar p={p} />
                <div>
                  <h2>{p.name ?? p.contact}</h2>
                  <p>{p.name ? p.contact : "Aún no ha entrado"}</p>
                  <PersonState p={p} />
                </div>
                <button className="n-icon" aria-label="Cerrar" onClick={() => setSel(null)}>
                  ×
                </button>
              </header>
              <h3 className="e-sub">Celulares</h3>
              {mine.length === 0 ? (
                <p className="n-help">
                  {p.pending
                    ? "Su celular se registra cuando entre por primera vez."
                    : "Sin celulares registrados."}
                </p>
              ) : (
                <ul className="e-mini">
                  {mine.map((d) => (
                    <li key={d.id}>
                      <span>
                        {d.name}
                        {d.shared && " · compartido"}
                      </span>
                      <span className="n-state" data-tone={d.status === "ok" ? "ok" : "warn"}>
                        {d.note}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <h3 className="e-sub">Permisos</h3>
              <PersonEditor eq={eq} p={p} />
            </>
          ) : (
            <>
              <header className="e-pane-head">
                <div>
                  <h2>Invitar persona</h2>
                  <p>Correo o celular, más lo que podrá hacer.</p>
                </div>
              </header>
              <InviteForm eq={eq} />
            </>
          )}
        </aside>
      </div>
    </div>
  );
}

// ---- 3. Por permiso: invert the table. Each permission lists who holds it ----
function PorPermiso({ eq, frame, canManage }: PageProps) {
  const [adding, setAdding] = useState(false);
  if (!canManage) return <Blocked frame={frame} />;
  return (
    <div className="n-page">
      <Head>
        <button className="n-primary" onClick={() => setAdding((v) => !v)} aria-expanded={adding}>
          Invitar persona
        </button>
      </Head>
      <OfflineStrip eq={eq} />
      {adding && (
        <section className="n-section e-card" aria-label="Invitar persona">
          <InviteForm eq={eq} compact onDone={() => setAdding(false)} />
        </section>
      )}
      <p className="e-legend">
        Cada permiso muestra a quién se le dio. Toca un nombre para dárselo o quitárselo.
      </p>
      {groups.map(([name, ids]) => (
        <section key={name} className="n-section" aria-labelledby={`e-g-${name}`}>
          <header className="n-section-head">
            <h2 id={`e-g-${name}`}>{name}</h2>
          </header>
          <ul className="e-list">
            {ids.map((id) => {
              const holders = eq.people.filter((p) => p.perms[id]);
              return (
                <li key={id} className="e-row e-perm-row">
                  <div>
                    <strong>{label[id]}</strong>
                    <small>{effect[id]}</small>
                  </div>
                  <div className="e-chips" role="group" aria-label={`Quién tiene ${label[id]}`}>
                    {eq.people.map((p) => {
                      const why = eq.lockReason(p, id);
                      return (
                        <button
                          key={p.id}
                          className="e-chip"
                          aria-pressed={!!p.perms[id]}
                          disabled={!!why}
                          title={why}
                          onClick={() => eq.setPerm(p.id, id, !p.perms[id])}
                        >
                          {p.name?.split(" ")[0] ?? p.contact}
                        </button>
                      );
                    })}
                  </div>
                  <span className="e-sum">
                    {holders.length === 0 ? "Nadie" : `${holders.length}`}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      <section className="n-section" aria-labelledby="e-state">
        <header className="n-section-head">
          <h2 id="e-state">Invitaciones pendientes</h2>
        </header>
        {eq.people.filter((p) => p.pending).length === 0 ? (
          <p className="i-empty">Nadie por entrar.</p>
        ) : (
          <ul className="e-list">
            {eq.people
              .filter((p) => p.pending)
              .map((p) => (
                <li key={p.id} className="e-row e-device">
                  <div>
                    <strong>{p.contact}</strong>
                    <small>
                      {p.pending} · {count(p.perms)} permisos
                    </small>
                  </div>
                  <span />
                  <div className="e-actions">
                    <button
                      className="n-button"
                      disabled={!eq.online}
                      onClick={() => eq.resend(p.id)}
                    >
                      Reenviar
                    </button>
                    <button
                      className="n-button e-danger"
                      disabled={!eq.online}
                      onClick={() => eq.remove(p.id)}
                    >
                      Cancelar
                    </button>
                  </div>
                </li>
              ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export const variants = [
  { name: "Lista", Page: Lista },
  { name: "Panel", Page: Panel },
  { name: "Por permiso", Page: PorPermiso },
];
