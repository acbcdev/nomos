import { useEffect, useLayoutEffect, useRef } from "react";
import type { Frame } from "../marco/ui";
import { useBiz, useCatalog, useSalonConfig } from "./config";
import { allowed, label, needs, type Equipo, type Role, type SectionId } from "./data";
import { EquipoPage } from "./Equipo";
import { Blocked, Devices } from "./parts";
import { Catalogo, Cobros, General, Mesas } from "./Sections";

// Configuración as a dialog with a sidebar (direction from the user, 2026-12-15). Sections follow
// UI-REDESIGN.md §7/§8; the sidebar only lists what the active person can open (no permission, no link).
const groups: readonly (readonly [string, readonly (readonly [SectionId, string])[]])[] = [
  [
    "Negocio",
    [
      ["general", "General"],
      ["cobros", "Cobros"],
      ["catalogo", "Catálogo"],
      ["mesas", "Mesas"],
    ],
  ],
  [
    "Personas",
    [
      ["equipo", "Equipo"],
      ["dispositivos", "Dispositivos"],
    ],
  ],
  ["Este navegador", [["apariencia", "Apariencia"]]],
];
export const sectionIds = groups.flatMap(([, items]) => items.map(([id]) => id));
const title = Object.fromEntries(groups.flatMap(([, items]) => items)) as Record<SectionId, string>;

function Appearance({ frame }: { frame: Frame }) {
  return (
    <div className="n-page">
      <header className="n-head">
        <h1>Apariencia</h1>
        <p className="n-lede">
          Paleta de color. Claro u oscuro sigue al sistema. Se guarda en este navegador.
        </p>
      </header>
      <div className="e-swatches" role="radiogroup" aria-label="Paleta">
        {frame.palettes.map((p, i) => (
          <button
            key={p.id}
            className="n-button"
            role="radio"
            aria-checked={frame.palette.id === p.id}
            onClick={() => frame.onPaletteChange(i)}
          >
            {p.name}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Settings({
  eq,
  frame,
  role,
  section,
  onSection,
  onClose,
}: {
  eq: Equipo;
  frame: Frame;
  role: Role;
  section: SectionId;
  onSection: (s: SectionId) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const biz = useBiz(eq.online);
  const cat = useCatalog(eq.online);
  const salon = useSalonConfig(eq.online);
  useLayoutEffect(() => {
    const d = ref.current;
    if (d && !d.open) {
      d.showModal();
      d.focus(); // no ring on the first sidebar item
    }
  }, []);
  const msg = eq.notice || biz.notice || cat.notice || salon.notice;
  useEffect(() => {
    if (!msg) return;
    const timer = setTimeout(() => {
      eq.clearNotice();
      biz.clear();
      cat.clear();
      salon.clear();
    }, 4200);
    return () => clearTimeout(timer);
  }, [msg]); // eslint-disable-line react-hooks/exhaustive-deps

  const ok = allowed(role, section);
  const need = needs[section];
  return (
    <dialog
      ref={ref}
      className="e-settings"
      tabIndex={-1}
      aria-label="Configuración"
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current?.close()}
    >
      <nav className="e-side" aria-label="Secciones de configuración">
        <p className="e-side-title">Configuración</p>
        {groups.map(([group, items]) => {
          const visible = items.filter(([id]) => allowed(role, id));
          return visible.length === 0 ? null : (
            <div key={group} className="e-side-group">
              <p>{group}</p>
              {visible.map(([id, name]) => (
                <button
                  key={id}
                  aria-current={section === id ? "page" : undefined}
                  onClick={() => onSection(id)}
                >
                  {name}
                </button>
              ))}
            </div>
          );
        })}
      </nav>
      <div className="e-body">
        <button className="n-icon e-x" aria-label="Cerrar" onClick={() => ref.current?.close()}>
          ×
        </button>
        {!ok && need ? (
          <Blocked frame={frame} title={title[section]} need={label[need]} />
        ) : (
          <>
            {section === "general" && <General biz={biz} online={eq.online} />}
            {section === "cobros" && <Cobros biz={biz} online={eq.online} />}
            {section === "catalogo" && <Catalogo cat={cat} />}
            {section === "mesas" && <Mesas salon={salon} />}
            {section === "equipo" && <EquipoPage eq={eq} frame={frame} />}
            {section === "dispositivos" && (
              <div className="n-page">
                <Devices eq={eq} />
              </div>
            )}
            {section === "apariencia" && <Appearance frame={frame} />}
          </>
        )}
        {!eq.online && ok && section !== "apariencia" && section !== "mesas" && ( // Mesas says it in its own bar
          <p className="e-offline" role="status">
            Sin conexión: puedes ver lo cargado; guardar cambios necesita conexión.
          </p>
        )}
      </div>
      <p className="e-toast" role="status">
        {msg}
      </p>
    </dialog>
  );
}
