import { useState } from "react";
import { Check, Monitor, Moon, Palette, Sun } from "lucide-react";
import { accentStyle, normalizeAccent } from "./accent";
import type { FrameProps } from "./chrome";

const themes = [
  { id: "light", label: "Claro", icon: Sun },
  { id: "dark", label: "Oscuro", icon: Moon },
  { id: "system", label: "Sistema", icon: Monitor },
] as const;

export function Appearance({ frame }: { frame: FrameProps }) {
  const applied = frame.accent ?? frame.defaultAccent;
  const [draft, setDraft] = useState<string>(applied);
  const [error, setError] = useState(false);
  const [message, setMessage] = useState("");
  const preview = normalizeAccent(draft) ?? applied;

  return (
    <section className="panel appearance-panel" aria-labelledby="appearance-title">
      <div className="panel-heading appearance-heading">
        <span className="glyph">
          <Palette size={22} aria-hidden="true" />
        </span>
        <div>
          <h2 id="appearance-title">Apariencia</h2>
          <p>Ajusta el tema y el acento de este espacio. La firma visual de Nomos se mantiene.</p>
        </div>
      </div>
      <fieldset className="theme-field">
        <legend>Tema</legend>
        <div className="theme-options">
          {themes.map(({ id, label, icon: Icon }) => (
            <label key={id}>
              <input
                type="radio"
                name="theme"
                value={id}
                checked={frame.theme === id}
                onChange={() => frame.onThemeChange(id)}
              />
              <span className="theme-option">
                {frame.theme === id ? (
                  <Check size={17} aria-hidden="true" />
                ) : (
                  <Icon size={17} aria-hidden="true" />
                )}
                {label}
              </span>
            </label>
          ))}
        </div>
        <p className="appearance-help" role="status">
          {frame.theme === "system"
            ? `Siguiendo el dispositivo · ${frame.resolvedTheme === "dark" ? "Oscuro" : "Claro"}.`
            : "Tu elección se guarda en este navegador."}
        </p>
      </fieldset>
      <form
        className="appearance-form"
        onSubmit={(event) => {
          event.preventDefault();
          const value = normalizeAccent(draft);
          if (!value) {
            setError(true);
            setMessage("");
            return;
          }
          frame.onAccentChange(value);
          setDraft(value);
          setError(false);
          setMessage(`Acento aplicado: ${value}.`);
        }}
      >
        <div className="accent-setting">
          <div className="accent-control">
            <label htmlFor="accent-hex">Color de acento (HEX)</label>
            <div className="appearance-field">
              <span className="seed-dot" style={{ backgroundColor: preview }} aria-hidden="true" />
              <input
                id="accent-hex"
                value={draft}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                aria-invalid={error}
                aria-describedby={error ? "accent-help accent-error" : "accent-help"}
                onChange={(event) => {
                  setDraft(event.target.value);
                  setError(false);
                  setMessage("");
                }}
              />
            </div>
            <p id="accent-help" className="appearance-help">
              Admite 3 o 6 dígitos, como #C75 o #341E13.
            </p>
            {error && (
              <p id="accent-error" role="alert">
                Introduce un color HEX válido.
              </p>
            )}
          </div>
          <figure
            className="palette-preview"
            data-theme={frame.resolvedTheme}
            style={accentStyle(preview)}
          >
            <figcaption>Vista previa</figcaption>
            <div className="palette-swatches">
              <span>Principal</span>
              <span>Selección</span>
              <span>Superficie</span>
            </div>
          </figure>
        </div>
        <div className="appearance-actions">
          <button type="submit" className="primary-action">
            Aplicar color
          </button>
          <button
            type="button"
            className="demo-button"
            onClick={() => {
              frame.onAccentChange(null);
              setDraft(frame.defaultAccent);
              setError(false);
              setMessage("Se restauró el color de cada variante.");
            }}
          >
            Restaurar acento
          </button>
        </div>
        <p className="appearance-feedback" role="status">
          {message}
        </p>
      </form>
    </section>
  );
}
