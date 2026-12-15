import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import "@fontsource-variable/manrope";
import { getArea, type Area } from "../marco/demo";
import { getSystemTheme, palettes, savePalette, subscribeSystemTheme } from "../marco/theme";
import type { Frame } from "../marco/ui";
import { Shell } from "../inicio/Shell";
import { homes } from "../inicio/Homes";
import { useSalon } from "../inicio/salon";
import { roles, scenarios, useCaja, type Role, type Scenario } from "./caja";
import { variants } from "./Variants";
import "../marco/base.css";
import "../marco/palettes.css";
import "../marco/picker.css";
import "../inicio/inicio.css";
import "../inicio/cobro.css";
import "./caja.css";

// Round 4 compares where Caja lives; ronda-1/ and ronda-2/ hold the earlier rounds (discarded).
const { Home, Plan } = homes[0];
const hasArea = () => new URLSearchParams(location.search).has("area");

// ponytail: same storage key as marco/theme.ts, so the palette chosen there carries over.
function readPalette() {
  try {
    return Math.max(
      0,
      palettes.findIndex(
        ({ id }) => id === localStorage.getItem("nomos:prototype:marco-2:palette"),
      ),
    );
  } catch {
    return 0;
  }
}
function readVariant() {
  const v = parseInt(new URLSearchParams(location.search).get("v") ?? "", 10);
  return v >= 1 && v <= variants.length ? v - 1 : 0;
}
function readRole(): Role {
  const p = new URLSearchParams(location.search).get("p");
  return roles.find(([id]) => id === p)?.[0] ?? "all";
}
function readScenario(): Scenario {
  const s = new URLSearchParams(location.search).get("s");
  return scenarios.find(([id]) => id === s)?.[0] ?? "active";
}

// One shift (salon + caja) per scenario/replay, so a cash sale in Mesas moves the expected cash.
function Stage({
  frame,
  current,
  scenario,
  role,
  mount,
}: {
  frame: Frame;
  current: number;
  scenario: Scenario;
  role: Role;
  mount: number;
}) {
  const salon = useSalon();
  const caja = useCaja(salon, scenario, !frame.offline, role);
  const { notice, clearNotice } = caja;
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(clearNotice, 3600);
    return () => clearTimeout(timer);
  }, [notice, clearNotice]);
  const slots = variants[current].slots(caja, frame);
  // The toast rides in the `top` slot: it must sit inside Shell's themed root to get its colors.
  const top = (
    <>
      {slots.top}
      <p className="h-toast k-toast" role="status">
        {notice}
      </p>
    </>
  );
  return (
    <Shell frame={frame} Home={Home} Plan={Plan} mount={mount} salon={salon} {...slots} top={top} />
  );
}

export function Prototype() {
  const [current, setCurrent] = useState(readVariant);
  const [mount, setMount] = useState(0);
  const [palette, setPalette] = useState(readPalette);
  const [area, setArea] = useState<Area>(() =>
    hasArea() ? getArea() : variants[readVariant()].home,
  );
  const [scenario, setScenario] = useState(readScenario);
  const [role, setRole] = useState(readRole);
  const [offline, setOffline] = useState(false);
  const resolvedTheme = useSyncExternalStore(subscribeSystemTheme, getSystemTheme) as
    | "light"
    | "dark";
  const picker = useRef<HTMLElement>(null);
  const highlight = useRef<HTMLSpanElement>(null);
  const items = useRef<(HTMLButtonElement | null)[]>([]);

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme;
  }, [resolvedTheme]);

  useLayoutEffect(() => {
    // Opens where the variant lives: record it in the URL so back/forward stay here.
    if (!hasArea()) {
      const url = new URL(location.href);
      url.searchParams.set("area", variants[readVariant()].home);
      history.replaceState(null, "", url);
    }
    const frame = requestAnimationFrame(() =>
      requestAnimationFrame(() => picker.current?.setAttribute("data-ready", "")),
    );
    const onPopState = () => setArea(getArea());
    window.addEventListener("popstate", onPopState);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("popstate", onPopState);
    };
  }, []);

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
    history.replaceState(null, "", url);
    window.addEventListener("resize", moveHighlight);
    return () => window.removeEventListener("resize", moveHighlight);
  }, [current]);

  useLayoutEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (
        event.target instanceof HTMLElement &&
        (event.target.matches("input,textarea,select") || event.target.isContentEditable)
      )
        return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const number = parseInt(event.key, 10);
      if (number >= 1 && number <= variants.length) switchTo(number - 1);
      else if (event.key === "ArrowRight") switchTo((current + 1) % variants.length);
      else if (event.key === "ArrowLeft")
        switchTo((current - 1 + variants.length) % variants.length);
      else if (event.key === "r" || event.key === "R") setMount((n) => n + 1);
      else return;
      event.preventDefault();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  });

  function switchTo(index: number) {
    setCurrent(index);
    setMount((n) => n + 1);
    // Each placement lives on one screen (Inicio or Mesas): land there.
    const { home } = variants[index];
    const url = new URL(location.href);
    url.searchParams.set("area", home);
    history.replaceState(null, "", url);
    setArea(home);
  }
  function pickRole(next: Role) {
    setRole(next);
    setMount((n) => n + 1);
    const url = new URL(location.href);
    url.searchParams.set("p", next);
    history.replaceState(null, "", url);
  }
  function pickScenario(next: Scenario) {
    setScenario(next);
    setMount((n) => n + 1);
    const url = new URL(location.href);
    url.searchParams.set("s", next);
    history.replaceState(null, "", url);
  }

  const frame: Frame = {
    area,
    variant: current + 1,
    offline,
    resolvedTheme,
    palette: palettes[palette],
    palettes,
    onPaletteChange: (index: number) => {
      setPalette(index);
      savePalette(index);
    },
    onOffline: () => setOffline((value) => !value),
    onNavigate: (next: Area, href: string) => {
      if (area === next) return;
      history.pushState(null, "", href);
      setArea(next);
      window.scrollTo(0, 0);
      requestAnimationFrame(() => document.getElementById("main")?.focus({ preventScroll: true }));
    },
  };

  return (
    <>
      <Stage
        key={`${scenario}-${role}-${mount}`}
        frame={frame}
        current={current}
        scenario={scenario}
        role={role}
        mount={mount}
      />
      <div className="proto-controls">
        <label className="proto-scenario">
          Escenario
          <select
            value={scenario}
            onChange={(event) => pickScenario(event.target.value as Scenario)}
          >
            {scenarios.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label className="proto-scenario">
          Permisos
          <select value={role} onChange={(event) => pickRole(event.target.value as Role)}>
            {roles.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <nav ref={picker} className="proto-picker" aria-label="Prototype variants">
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
