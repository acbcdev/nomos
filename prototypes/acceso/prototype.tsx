import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import "@fontsource-variable/manrope";
import { accentStyle } from "../marco/accent";
import { getSystemTheme, palettes, subscribeSystemTheme } from "../marco/theme";
import { DEMO_CODE, DEMO_PIN, scenes, useAcceso } from "./data";
import { Directo } from "./directo";
import { Inside } from "./parts";
import "../marco/base.css";
import "../marco/palettes.css";
import "../marco/picker.css";
import "../marco/shell.css";
import "../marco/editorial.css";
import "./acceso.css";

// Directo was chosen, with the errors of Al pie (nothing moves) and Aviso (the way out inside) merged.
const variants = [{ name: "Directo" }];

function Stage({ scene, online }: { scene: number; online: boolean }) {
  const a = useAcceso(scenes[scene][1], online);
  return a.step === "in" ? (
    <Inside a={a} />
  ) : (
    <div className="a-door">
      <Directo a={a} />
    </div>
  );
}

function readPalette() {
  try {
    const id = localStorage.getItem("nomos:prototype:marco-2:palette");
    return palettes.find((x) => x.id === id) ?? palettes[0];
  } catch {
    return palettes[0];
  }
}
function read(key: string, max: number) {
  const n = parseInt(new URLSearchParams(location.search).get(key) ?? "", 10);
  return n >= 1 && n <= max ? n - 1 : 0;
}

export function Prototype() {
  const [current, setCurrent] = useState(() => read("v", variants.length));
  const [state, setState] = useState(() => read("s", scenes.length));
  const [mount, setMount] = useState(0);
  const [offline, setOffline] = useState(() => !!scenes[read("s", scenes.length)][1].offline);
  const [palette] = useState(readPalette);
  const theme = useSyncExternalStore(subscribeSystemTheme, getSystemTheme);
  const picker = useRef<HTMLElement>(null);
  const highlight = useRef<HTMLSpanElement>(null);
  const items = useRef<(HTMLButtonElement | null)[]>([]);

  function show(v: number, s: number) {
    const next = (s + scenes.length) % scenes.length;
    setCurrent((v + variants.length) % variants.length);
    setState(next);
    setOffline(!!scenes[next][1].offline);
    setMount((n) => n + 1);
  }

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  useEffect(() => {
    const frame = requestAnimationFrame(() =>
      requestAnimationFrame(() => picker.current?.setAttribute("data-ready", "")),
    );
    return () => cancelAnimationFrame(frame);
  }, []);
  useLayoutEffect(() => {
    function move() {
      const item = items.current[current];
      if (!item || !highlight.current) return;
      highlight.current.style.width = `${item.offsetWidth}px`;
      highlight.current.style.transform = `translateX(${item.offsetLeft}px)`;
    }
    move();
    const url = new URL(location.href);
    url.searchParams.set("v", String(current + 1));
    url.searchParams.set("s", String(state + 1));
    history.replaceState(null, "", url);
    window.addEventListener("resize", move);
    return () => window.removeEventListener("resize", move);
  }, [current, state]);
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.target instanceof HTMLElement && e.target.matches("input,textarea,select")) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const n = parseInt(e.key, 10);
      if (n >= 1 && n <= variants.length) show(n - 1, state);
      else if (e.key === "ArrowRight") show(current + 1, state);
      else if (e.key === "ArrowLeft") show(current - 1, state);
      else if (e.key === "ArrowDown") show(current, state + 1);
      else if (e.key === "ArrowUp") show(current, state - 1);
      else if (e.key === "r" || e.key === "R") show(current, state);
      else return;
      e.preventDefault();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  return (
    <>
      <div
        className={`v v-shell v-${palette.id}`}
        data-theme={theme}
        style={accentStyle(palette.accent)}
      >
        <Stage key={mount} scene={state} online={!offline} />
      </div>
      <div className="a-demo">
        <span>
          Demo · código {DEMO_CODE} · PIN {DEMO_PIN}
        </span>
        <label>
          <input type="checkbox" checked={offline} onChange={(e) => setOffline(e.target.checked)} />{" "}
          Sin conexión
        </label>
      </div>
      <nav ref={picker} className="proto-picker" aria-label="Prototype variants">
        <span ref={highlight} className="proto-picker-highlight" aria-hidden="true" />
        {variants.map(({ name }, i) => (
          <button
            key={name}
            ref={(item) => {
              items.current[i] = item;
            }}
            className="proto-picker-item"
            data-active={current === i ? "" : undefined}
            aria-current={current === i ? "true" : undefined}
            onClick={() => show(i, state)}
          >
            {name}
          </button>
        ))}
        <span className="proto-picker-divider" aria-hidden="true" />
        <div className="proto-picker-state" role="group" aria-label="State (↑/↓)">
          <span
            className="proto-picker-state-label"
            aria-live="polite"
            style={{ minWidth: `${Math.max(...scenes.map(([s]) => s.length))}ch` }}
          >
            {scenes[state][0]}
          </span>
          <span className="proto-picker-state-count">
            {state + 1}/{scenes.length}
          </span>
          <span className="proto-picker-state-steps">
            <button
              className="proto-picker-state-step"
              aria-label="Previous state (↑)"
              onClick={() => show(current, state - 1)}
            >
              ▴
            </button>
            <button
              className="proto-picker-state-step"
              aria-label="Next state (↓)"
              onClick={() => show(current, state + 1)}
            >
              ▾
            </button>
          </span>
        </div>
        <span className="proto-picker-divider" aria-hidden="true" />
        <button
          className="proto-picker-item proto-picker-replay"
          aria-label="Replay animation (R)"
          onClick={() => show(current, state)}
        >
          ↻
        </button>
      </nav>
    </>
  );
}
