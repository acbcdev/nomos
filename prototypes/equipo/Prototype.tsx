import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import "@fontsource-variable/manrope";
import { getArea, type Area } from "../marco/demo";
import { getSystemTheme, palettes, savePalette, subscribeSystemTheme } from "../marco/theme";
import type { Frame } from "../marco/ui";
import { Shell } from "../inicio/Shell";
import { homes } from "../inicio/Homes";
import { navAreas } from "../inicio/salon";
import { roles, useEquipo, type Role, type SectionId } from "./data";
import { Settings, sectionIds } from "./Settings";
import "../marco/base.css";
import "../marco/palettes.css";
import "../marco/picker.css";
import "../inicio/inicio.css";
import "../inicio/cobro.css";
import "../inventario/inventario.css";
import "../gastos/gastos.css";
import "./equipo.css";

// Decided: Sidebar dialog, Panel for Equipo, Mesas with the action bar; its Mover / Recortar is the icon tool with
// label (beat Segmento, Interruptor, En el área). One direction left; the picker keeps replay.
const variants = [{ name: "Barra" }];
function readArea(): Area {
  const a = getArea();
  return a === "configuracion" ? "inicio" : a;
}
function setParam(key: string, value: string | null) {
  const url = new URL(location.href);
  if (value === null) url.searchParams.delete(key);
  else url.searchParams.set(key, value);
  history.replaceState(null, "", url);
}
function readRole(): Role {
  const p = new URLSearchParams(location.search).get("p");
  return roles.find(([id]) => id === p)?.[0] ?? "admin";
}

// One Equipo state per variant/replay (and per role), so a save made in one place shows everywhere in that variant.
function Stage({
  frame,
  role,
  mount,
  settings,
  section,
  onSection,
  onClose,
}: {
  frame: Frame;
  role: Role;
  mount: number;
  settings: boolean;
  section: SectionId;
  onSection: (s: SectionId) => void;
  onClose: () => void;
}) {
  const eq = useEquipo(role, !frame.offline);
  const { Home, Plan } = homes[0];
  return (
    <Shell
      frame={frame}
      Home={Home}
      Plan={Plan}
      mount={mount}
      nav={navAreas}
      top={
        settings && (
          <Settings
            eq={eq}
            frame={frame}
            role={role}
            section={section}
            onSection={onSection}
            onClose={onClose}
          />
        )
      }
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
  // Configuración is a dialog over the app, not an area: it opens on load (?settings=0 to start without it).
  const [area, setArea] = useState<Area>(readArea);
  const [settings, setSettings] = useState(
    () => new URLSearchParams(location.search).get("settings") !== "0",
  );
  const [section, setSection] = useState<SectionId>(() => {
    const s = new URLSearchParams(location.search).get("s");
    return sectionIds.find((id) => id === s) ?? "mesas";
  });
  const [role, setRole] = useState(readRole);
  const [offline, setOffline] = useState(false);
  const resolvedTheme = useSyncExternalStore(subscribeSystemTheme, getSystemTheme) as
    | "light"
    | "dark";
  const picker = useRef<HTMLElement>(null);
  const roleBox = useRef<HTMLLabelElement>(null);
  const highlight = useRef<HTMLSpanElement>(null);
  const items = useRef<(HTMLButtonElement | null)[]>([]);

  // The settings dialog lives in the top layer; re-showing these popovers puts them above it.
  useLayoutEffect(() => {
    for (const el of [picker.current, roleBox.current]) {
      if (!el) continue;
      if (el.matches(":popover-open")) el.hidePopover();
      el.showPopover();
    }
  }, [mount, settings]);

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme;
  }, [resolvedTheme]);

  useLayoutEffect(() => {
    const frame = requestAnimationFrame(() =>
      requestAnimationFrame(() => picker.current?.setAttribute("data-ready", "")),
    );
    const onPopState = () => setArea(readArea());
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
      if (next === "configuracion") return setSettings(true);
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
      <Stage
        key={mount}
        frame={frame}
        role={role}
        mount={mount}
        settings={settings}
        section={section}
        onSection={(s) => {
          setSection(s);
          setParam("s", s);
        }}
        onClose={() => {
          setSettings(false);
          setParam("settings", "0");
        }}
      />
      <label ref={roleBox} popover="manual" className="proto-role">
        Permisos
        <select value={role} onChange={(event) => pickRole(event.target.value as Role)}>
          {roles.map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <nav ref={picker} popover="manual" className="proto-picker" aria-label="Prototype variants">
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
