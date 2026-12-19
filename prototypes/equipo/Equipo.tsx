import { useState } from "react";
import { count, type Equipo, type Perms, type Person, type Preset } from "./data";
import {
  Avatar,
  InviteForm,
  OfflineStrip,
  PermGroups,
  PermSummary,
  PersonState,
  PresetBar,
  type PageProps,
} from "./parts";

function SaveAsPreset({ eq, perms }: { eq: Equipo; perms: Perms }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState<string>();
  if (!open)
    return (
      <button
        className="n-button"
        disabled={!eq.online || count(perms) === 0}
        onClick={() => setOpen(true)}
      >
        Guardar como plantilla
      </button>
    );
  return (
    <form
      className="e-inline"
      onSubmit={(e) => {
        e.preventDefault();
        const failed = eq.savePreset(null, name, perms);
        setError(failed ?? undefined);
        if (!failed) {
          setOpen(false);
          setName("");
        }
      }}
    >
      <input
        className="i-in"
        aria-label="Nombre de la plantilla"
        aria-invalid={!!error}
        placeholder="Nombre de la plantilla"
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <button className="n-button">Guardar</button>
      <button type="button" className="n-button" onClick={() => setOpen(false)}>
        Cancelar
      </button>
      {error && <span data-error>{error}</span>}
    </form>
  );
}

function PersonEditor({ eq, p }: { eq: Equipo; p: Person }) {
  const removeWhy = eq.lockReason(p, "team.manage");
  return (
    <div className="e-editor">
      <PresetBar
        presets={eq.presets}
        disabled={!eq.online}
        onPick={(perms) => eq.setPerms(p.id, perms)}
      />
      <PermGroups
        perms={p.perms}
        lock={(id) => eq.lockReason(p, id)}
        onToggle={(id, on) => eq.setPerm(p.id, id, on)}
      />
      <div className="e-editor-actions">
        <SaveAsPreset eq={eq} perms={p.perms} />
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

function PeoplePane({ eq }: { eq: Equipo }) {
  const [sel, setSel] = useState<string | null>(null);
  const p = eq.people.find((x) => x.id === sel);
  const mine = p ? eq.devices.filter((d) => d.holders.includes(p.id)) : [];
  return (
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
  );
}

// ---- Plantillas: create, edit and delete permission presets ----
function PresetEditor({
  eq,
  preset,
  onDone,
}: {
  eq: Equipo;
  preset: Preset | null;
  onDone: (id: string | null) => void;
}) {
  const [name, setName] = useState(preset?.name ?? "");
  const [perms, setPerms] = useState<Perms>(preset?.perms ?? {});
  const [error, setError] = useState<string>();
  const locked = !!preset?.builtin;
  const used = preset
    ? eq.people.filter((p) => JSON.stringify(p.perms) === JSON.stringify(preset.perms)).length
    : 0;
  function save() {
    const failed = eq.savePreset(preset?.id ?? null, name, perms);
    setError(failed ?? undefined);
    if (!failed && !preset) onDone(null);
  }
  return (
    <>
      <header className="e-pane-head">
        <div>
          <h2>{preset ? preset.name : "Nueva plantilla"}</h2>
          <p>
            {locked
              ? "Incluida con Nomos: no se edita, pero puedes duplicarla."
              : "Un punto de partida: al aplicarla se copian sus permisos."}
          </p>
        </div>
        {preset && (
          <button className="n-icon" aria-label="Cerrar" onClick={() => onDone(null)}>
            ×
          </button>
        )}
      </header>
      <label className="i-field">
        <span className="i-label">
          Nombre
          {error && <span data-error>{error}</span>}
        </span>
        <input
          className="i-in"
          maxLength={40}
          autoComplete="off"
          disabled={locked}
          placeholder="Ej. Encargado de turno"
          aria-invalid={!!error}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      {locked ? (
        <fieldset disabled className="e-locked">
          <PermGroups perms={perms} lock={() => undefined} onToggle={() => {}} />
        </fieldset>
      ) : (
        <PermGroups
          perms={perms}
          lock={() => undefined}
          onToggle={(id, on) => setPerms((p) => ({ ...p, [id]: on }))}
        />
      )}
      <p className="n-help">
        {count(perms)} de 15 permisos.
        {preset &&
          used > 0 &&
          ` ${used} ${used === 1 ? "persona tiene" : "personas tienen"} exactamente estos permisos.`}{" "}
        Cambiar la plantilla no cambia los permisos de nadie.
      </p>
      <div className="e-editor-actions">
        {locked ? (
          <button
            className="n-primary"
            disabled={!eq.online}
            onClick={() => {
              const failed = eq.savePreset(null, `${preset.name} (copia)`, perms);
              setError(failed ?? undefined);
            }}
          >
            Duplicar como plantilla propia
          </button>
        ) : (
          <button
            className="n-primary"
            disabled={!eq.online || (!name.trim() && !preset)}
            onClick={save}
          >
            {preset ? "Guardar cambios" : "Crear plantilla"}
          </button>
        )}
        {preset && !locked && (
          <button
            className="n-button e-danger"
            disabled={!eq.online}
            onClick={() => {
              eq.deletePreset(preset.id);
              onDone(null);
            }}
          >
            Eliminar
          </button>
        )}
      </div>
    </>
  );
}

function PresetsPane({ eq }: { eq: Equipo }) {
  const [sel, setSel] = useState<string | null>(null);
  const [round, setRound] = useState(0); // remounts the editor after creating, so the form clears
  const preset = eq.presets.find((p) => p.id === sel) ?? null;
  return (
    <div className="e-split">
      <section aria-labelledby="e-presets">
        <header className="n-section-head">
          <h2 id="e-presets">Plantillas</h2>
          <span className="n-count">{eq.presets.length}</span>
          <button className="n-button e-new" aria-pressed={!preset} onClick={() => setSel(null)}>
            Nueva
          </button>
        </header>
        <ul className="e-list">
          {eq.presets.map((p) => (
            <li key={p.id}>
              <button
                className="e-row e-person e-compact e-preset"
                aria-current={sel === p.id}
                onClick={() => setSel(p.id)}
              >
                <span className="e-who">
                  <strong>{p.name}</strong>
                  <small>
                    {count(p.perms)} de 15 permisos{p.builtin ? " · Incluida" : ""}
                  </small>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>
      <aside className="e-pane" aria-live="polite">
        <PresetEditor
          key={`${sel ?? "new"}-${round}`}
          eq={eq}
          preset={preset}
          onDone={(id) => {
            setSel(id);
            setRound((n) => n + 1);
          }}
        />
      </aside>
    </div>
  );
}

export function EquipoPage({ eq }: PageProps) {
  const [tab, setTab] = useState<"personas" | "plantillas">("personas");
  return (
    <div className="n-page">
      <header className="n-head i-head">
        <div>
          <h1>Equipo</h1>
          <p className="n-lede">
            Quién puede entrar y qué puede hacer. Invita por correo o celular; entra con un código y
            su celular queda registrado en el primer ingreso.
          </p>
        </div>
        <div className="n-filter e-tabs" role="group" aria-label="Vista">
          {(["personas", "plantillas"] as const).map((t) => (
            <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>
              {t === "personas" ? "Personas" : "Plantillas"}
            </button>
          ))}
        </div>
      </header>
      <OfflineStrip eq={eq} />
      {tab === "personas" ? <PeoplePane eq={eq} /> : <PresetsPane eq={eq} />}
    </div>
  );
}
