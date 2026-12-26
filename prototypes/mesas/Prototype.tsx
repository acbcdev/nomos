import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import "@fontsource-variable/manrope";
import type { Area } from "../marco/demo";
import { getSystemTheme, palettes, savePalette, subscribeSystemTheme } from "../marco/theme";
import type { Frame } from "../marco/ui";
import { Shell } from "../inicio/Shell";
import { homes } from "../inicio/Homes";
import { flows, loadFlow, saveFlow, type Flow } from "./flows";
import { states, useService, type StateId } from "./model";
import { variants } from "./Variants";
import "../marco/base.css";
import "../marco/palettes.css";
import "../marco/picker.css";
import "../inicio/inicio.css";
import "../inicio/cobro.css";
import "./mesas.css";

const { Home, Plan } = homes[0];
const param = (key: string, max: number) => {
  const n = parseInt(new URLSearchParams(location.search).get(key) ?? "", 10);
  return n >= 1 && n <= max ? n - 1 : 0;
};

function Stage({
  frame,
  current,
  state,
  flow,
  mount,
}: {
  frame: Frame;
  current: number;
  state: StateId;
  flow: Flow;
  mount: number;
}) {
  const service = useService(state, frame.offline, flow);
  const { View, look, Side } = variants[current];
  return (
    <Shell
      frame={frame}
      Home={Home}
      Plan={Plan}
      mount={mount}
      pages={{ mesas: <View service={service} look={look} Side={Side} /> }}
    />
  );
}

export function Prototype() {
  const [current, setCurrent] = useState(() => param("v", variants.length));
  const [state, setState] = useState(() => param("s", states.length));
  const [flow, setFlow] = useState(loadFlow);
  const [mount, setMount] = useState(0);
  const [palette, setPalette] = useState(0);
  const [area, setArea] = useState<Area>("mesas");
  const [offline, setOffline] = useState(() => states[param("s", states.length)][0] === "offline");
  const theme = useSyncExternalStore(subscribeSystemTheme, getSystemTheme) as "light" | "dark";
  const picker = useRef<HTMLElement>(null);
  const highlight = useRef<HTMLSpanElement>(null);
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  const select = useRef<HTMLSelectElement>(null);

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    requestAnimationFrame(() =>
      requestAnimationFrame(() => picker.current?.setAttribute("data-ready", "")),
    );
  }, []);

  function switchTo(index: number) {
    setCurrent((index + variants.length) % variants.length);
    setArea("mesas");
    setMount((n) => n + 1);
  }
  function toState(index: number) {
    const next = (index + states.length) % states.length;
    setState(next);
    setOffline(states[next][0] === "offline");
    setArea("mesas");
    setMount((n) => n + 1);
  }

  useLayoutEffect(() => {
    function moveHighlight() {
      const item = items.current[current];
      if (!item || !highlight.current) return;
      highlight.current.style.width = `${item.offsetWidth}px`;
      highlight.current.style.transform = `translateX(${item.offsetLeft}px)`;
    }
    moveHighlight();
    const url = new URL(location.href);
    url.searchParams.set("v", String(current + 1));
    url.searchParams.set("s", String(state + 1));
    history.replaceState(null, "", url);
    window.addEventListener("resize", moveHighlight);
    return () => window.removeEventListener("resize", moveHighlight);
  }, [current, state]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const el = event.target as HTMLElement;
      if (
        (el.matches("input,textarea,select,option") && el !== select.current) ||
        el.isContentEditable
      )
        return;
      if (event.metaKey || event.ctrlKey || event.altKey || document.querySelector("dialog[open]"))
        return;
      const number = parseInt(event.key, 10);
      if (number >= 1 && number <= variants.length) switchTo(number - 1);
      else if (event.key === "ArrowRight") switchTo(current + 1);
      else if (event.key === "ArrowLeft") switchTo(current - 1);
      else if (event.key === "ArrowDown") toState(state + 1);
      else if (event.key === "ArrowUp") toState(state - 1);
      else if (event.key === "r" || event.key === "R") setMount((n) => n + 1);
      else return;
      event.preventDefault();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  });

  const frame: Frame = {
    area,
    variant: current + 1,
    offline,
    resolvedTheme: theme,
    palette: palettes[palette],
    palettes,
    onPaletteChange: (index: number) => {
      setPalette(index);
      savePalette(index);
    },
    onOffline: () => setOffline((v) => !v),
    onNavigate: (next: Area) => setArea(next),
  };

  return (
    <>
      <Stage
        key={`${current}-${state}-${flow.id}-${mount}`}
        frame={frame}
        current={current}
        state={states[state][0]}
        flow={flow}
        mount={mount}
      />
      <nav
        ref={picker}
        data-position="top"
        className="proto-picker"
        aria-label="Prototype variants"
      >
        <span ref={highlight} className="proto-picker-highlight" aria-hidden="true" />
        {variants.map(({ name }, index) => (
          <button
            key={name}
            ref={(item) => {
              items.current[index] = item;
            }}
            className="proto-picker-item"
            data-active={current === index ? "" : undefined}
            aria-current={current === index ? "true" : undefined}
            onClick={() => switchTo(index)}
          >
            {name}
          </button>
        ))}
        <span className="proto-picker-divider" aria-hidden="true" />
        <select
          className="proto-picker-state"
          aria-label="Flujo"
          value={flow.id}
          onChange={(e) => {
            const next = flows.find((f) => f.id === e.target.value)!;
            saveFlow(next);
            setFlow(next);
            setArea("mesas");
          }}
        >
          {flows.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>
        <select
          ref={select}
          className="proto-picker-state"
          aria-label="State (↑/↓)"
          value={state}
          onChange={(e) => toState(Number(e.target.value))}
        >
          {states.map(([id, name], i) => (
            <option key={id} value={i}>
              {name}
            </option>
          ))}
        </select>
        <span className="proto-picker-divider" aria-hidden="true" />
        <button
          className="proto-picker-item proto-picker-replay"
          aria-label="Replay animation (R)"
          onClick={() => setMount((n) => n + 1)}
        >
          ↻
        </button>
      </nav>
    </>
  );
}
