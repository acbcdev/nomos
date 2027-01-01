import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import "@fontsource-variable/manrope";
import { getArea, type Area } from "../marco/demo";
import { getSystemTheme, palettes, savePalette, subscribeSystemTheme } from "../marco/theme";
import type { Frame } from "../marco/ui";
import { Shell } from "../inicio/shell";
import { homes } from "../inicio/homes";
import { navAreas } from "../inicio/salon";
import { NAME, roles, useNotas, type Role } from "./data";
import { Lateral2 } from "./nota";
import { permsOf, Toast } from "./parts";
import "../marco/base.css";
import "../marco/palettes.css";
import "../marco/picker.css";
import "../inicio/inicio.css";
import "../inicio/cobro.css";
import "../inventario/inventario.css";
import "../gastos/gastos.css";
import "./notas.css";

// One variant, as in Gastos: Lateral (Lateral2 in Nota.tsx). Discarded rounds: ronda-1/2/3 and the unused exports of Nota.tsx.
const variants = [{ name: "Lateral", Page: Lateral2 }];
function readRole(): Role {
  const p = new URLSearchParams(location.search).get("p");
  return roles.find(([id]) => id === p)?.[0] ?? "all";
}

// One set of Notas per variant/replay (and per role), so a save made in one place shows everywhere in that variant.
function Stage({
  frame,
  current,
  role,
  mount,
}: {
  frame: Frame;
  current: number;
  role: Role;
  mount: number;
}) {
  const n = useNotas(role, !frame.offline);
  const Page = variants[current].Page;
  const { Home, Plan } = homes[0];
  return (
    <Shell
      frame={frame}
      Home={Home}
      Plan={Plan}
      mount={mount}
      // As in production (availableBusinessLinks): no permission, no link. The page is only reachable by URL.
      nav={(permsOf(role).notes ? navAreas : navAreas.filter(({ id }) => id !== "notas")).map((a) =>
        a.id === "notas" ? { ...a, label: NAME } : a,
      )}
      pages={{ notas: <Page n={n} perms={permsOf(role)} /> }}
      top={<Toast n={n} />}
    />
  );
}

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

export function Prototype() {
  const [current, setCurrent] = useState(readVariant);
  const [mount, setMount] = useState(0);
  const [palette, setPalette] = useState(readPalette);
  const [area, setArea] = useState<Area>(() =>
    new URLSearchParams(location.search).has("area") ? getArea() : "notas",
  );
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
    // Opens on Notas: record it in the URL so back/forward stay on this page.
    if (!new URLSearchParams(location.search).has("area")) {
      const url = new URL(location.href);
      url.searchParams.set("area", "notas");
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
  }, [current]);

  function switchTo(index: number) {
    setCurrent(index);
    setMount((n) => n + 1);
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

  function pickRole(next: Role) {
    setRole(next);
    const url = new URL(location.href);
    url.searchParams.set("p", next);
    history.replaceState(null, "", url);
    setMount((n) => n + 1);
  }

  return (
    <>
      <Stage key={mount} frame={frame} current={current} role={role} mount={mount} />
      <label className="proto-role">
        Permisos
        <select value={role} onChange={(event) => pickRole(event.target.value as Role)}>
          {roles.map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </label>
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
