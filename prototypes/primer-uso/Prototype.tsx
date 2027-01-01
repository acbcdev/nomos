// Round 3: round 1 Lista was chosen; its first row now leads to the round 2 import and review.
// Round 2. Question: the business is set up by sending photos or using an agent; where is that reviewed?
// Round 1 (manual setup: Guía, Lista, Vendiendo) is in ronda-1/.
// Three variants, switchable with ?v= (←/→), scenes with ?s= (↑/↓).
import { useEffect, useLayoutEffect, useState, useSyncExternalStore } from "react";
import "@fontsource-variable/manrope";
import { accentStyle } from "../marco/accent";
import type { Area } from "../marco/demo";
import { getSystemTheme, palettes, subscribeSystemTheme } from "../marco/theme";
import type { Frame } from "../marco/ui";
import { useStart } from "./data";
import { useImport, type Kind, type Phase } from "./importer";
import { variants } from "./Variants";
import "../marco/base.css";
import "../marco/palettes.css";
import "../marco/picker.css";
import "../marco/shell.css";
import "../marco/editorial.css";
import "../inicio/inicio.css";
import "../inicio/cobro.css";
import "../inventario/inventario.css";
import "./primer-uso.css";

const scenes: readonly (readonly [string, Phase, Kind])[] = [
  ["sin importar", "empty", "foto"],
  ["leyendo", "reading", "foto"],
  ["borrador · foto", "draft", "foto"],
  ["borrador · archivo", "draft", "archivo"],
  ["borrador · texto", "draft", "texto"],
  ["no se lee", "failed", "foto"],
];

const read = (key: string, max: number) => {
  const n = parseInt(new URLSearchParams(location.search).get(key) ?? "", 10);
  return n >= 1 && n <= max ? n - 1 : 0;
};

function Stage({
  current,
  scene,
  frame,
  mount,
}: {
  current: number;
  scene: number;
  frame: Frame;
  mount: number;
}) {
  const s = useStart(!frame.offline);
  const im = useImport(s, scenes[scene][1], scenes[scene][2]);
  const { View } = variants[current];
  return <View s={s} im={im} frame={frame} mount={mount} />;
}

export function Prototype() {
  const [current, setCurrent] = useState(() => read("v", variants.length));
  const [scene, setScene] = useState(() => read("s", scenes.length));
  const [mount, setMount] = useState(0);
  const [offline, setOffline] = useState(false);
  const [area, setArea] = useState<Area>("inicio");
  const theme = useSyncExternalStore(subscribeSystemTheme, getSystemTheme);

  function show(v: number, s: number) {
    setCurrent((v + variants.length) % variants.length);
    setScene((s + scenes.length) % scenes.length);
    setArea("inicio");
    setMount((n) => n + 1);
  }

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  useLayoutEffect(() => {
    const url = new URL(location.href);
    url.searchParams.set("v", String(current + 1));
    url.searchParams.set("s", String(scene + 1));
    history.replaceState(null, "", url);
  }, [current, scene]);
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.target instanceof HTMLElement && e.target.matches("input,textarea,select")) return;
      if (e.metaKey || e.ctrlKey || e.altKey || document.querySelector("dialog[open]")) return;
      const n = parseInt(e.key, 10);
      if (n >= 1 && n <= variants.length) show(n - 1, scene);
      else if (e.key === "ArrowRight") show(current + 1, scene);
      else if (e.key === "ArrowLeft") show(current - 1, scene);
      else if (e.key === "ArrowDown") show(current, scene + 1);
      else if (e.key === "ArrowUp") show(current, scene - 1);
      else if (e.key === "r" || e.key === "R") show(current, scene);
      else return;
      e.preventDefault();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  const palette = palettes[0];
  const frame: Frame = {
    area,
    variant: current + 1,
    offline,
    resolvedTheme: theme,
    palette,
    palettes,
    onPaletteChange: () => {},
    onOffline: () => setOffline((v) => !v),
    onNavigate: setArea,
  };

  return (
    <>
      {/* The guide has no shell, so the theme root wraps every variant. */}
      <div
        className={`v v-shell v-${palette.id} p-root`}
        data-theme={theme}
        style={accentStyle(palette.accent)}
      >
        <Stage
          key={`${current}-${scene}-${mount}`}
          current={current}
          scene={scene}
          frame={frame}
          mount={mount}
        />
      </div>
      <nav className="proto-picker" aria-label="Prototype variants">
        {variants.map(({ name }, i) => (
          <button
            key={name}
            className="proto-picker-item"
            data-active={current === i ? "" : undefined}
            aria-current={current === i ? "true" : undefined}
            onClick={() => show(i, scene)}
          >
            {name}
          </button>
        ))}
        <span className="proto-picker-divider" aria-hidden="true" />
        <select
          className="proto-picker-state"
          aria-label="Escenario (↑/↓)"
          value={scene}
          onChange={(e) => show(current, Number(e.target.value))}
        >
          {scenes.map(([name], i) => (
            <option key={name} value={i}>
              {name}
            </option>
          ))}
        </select>
        <button
          className="proto-picker-item"
          aria-pressed={offline}
          data-active={offline ? "" : undefined}
          onClick={() => setOffline((v) => !v)}
        >
          Sin conexión
        </button>
        <button
          className="proto-picker-item proto-picker-replay"
          aria-label="Reiniciar (R)"
          onClick={() => show(current, scene)}
        >
          ↻
        </button>
      </nav>
    </>
  );
}
