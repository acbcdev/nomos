import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import "@fontsource-variable/manrope";
import { getArea, type Area } from "../marco/demo";
import { getSystemTheme, palettes, savePalette, subscribeSystemTheme } from "../marco/theme";
import type { Frame } from "../marco/ui";
import { Shell } from "../inicio/Shell";
import { homes } from "../inicio/Homes";
import { useSalon } from "../inicio/salon";
import { useCaja } from "../caja/caja";
import { cajaRoleOf, kindName, roles, useRevision, type Role } from "./data";
import { Toast } from "./parts";
import { variants } from "./Variants";
import "../marco/base.css";
import "../marco/palettes.css";
import "../marco/picker.css";
import "../inicio/inicio.css";
import "../inicio/cobro.css";
import "../caja/caja.css";
import "../inventario/inventario.css";
import "./revision.css";

// Round 1: where Por revisar lives. Panel and Cola are a page under Inicio (reached from Por atender and
// from the Caja card); En contexto has no page and resolves in Inicio's right column.
function readRole(): Role {
  const p = new URLSearchParams(location.search).get("p");
  return roles.find(([id]) => id === p)?.[0] ?? "all";
}
function setParam(key: string, value: string | null) {
  const url = new URL(location.href);
  if (value === null) url.searchParams.delete(key);
  else url.searchParams.set(key, value);
  history.replaceState(null, "", url);
}

// One set of cases per variant/replay (and per role), so a decision made in one place shows everywhere.
function Stage({
  frame,
  current,
  role,
  cajas,
  mount,
  page,
  onPage,
}: {
  frame: Frame;
  current: number;
  role: Role;
  cajas: number;
  mount: number;
  page: boolean;
  onPage: (open: boolean) => void;
}) {
  const salon = useSalon();
  const rev = useRevision(role, !frame.offline, cajas);
  const held = rev.held.map(({ kind }) => kindName[kind].toLowerCase());
  const caja = useCaja(
    salon,
    "active",
    !frame.offline,
    cajaRoleOf[role],
    held.length ? [`Esperan revisión: ${held.join(" y ")}.`] : [],
  );
  // Leaving Por revisar through the sidebar (Inicio is already the area, so the shell would ignore it).
  const inner: Frame = {
    ...frame,
    onNavigate: (area, href) => {
      onPage(false);
      // Links are built while rv=1 may be in the URL; leaving the page drops it.
      const url = new URL(href, location.href);
      url.searchParams.delete("rv");
      frame.onNavigate(area, `${url.pathname}${url.search}`);
    },
  };
  const { Home, Plan } = homes[0];
  return (
    <Shell
      frame={inner}
      Home={Home}
      Plan={Plan}
      mount={mount}
      salon={salon}
      pages={{
        inicio: variants[current].render({
          frame: inner,
          rev,
          salon,
          caja,
          page,
          openPage: () => onPage(true),
        }),
      }}
      top={<Toast rev={rev} />}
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
  const [area, setArea] = useState<Area>(getArea);
  // First load starts where the chosen variant differs, same as flipping.
  const [page, setPage] = useState(
    () => new URLSearchParams(location.search).has("rv") || readVariant() < 2,
  );
  const [role, setRole] = useState(readRole);
  const [cajas, setCajas] = useState(() =>
    new URLSearchParams(location.search).get("c") === "2" ? 2 : 1,
  );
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
    const frame = requestAnimationFrame(() =>
      requestAnimationFrame(() => picker.current?.setAttribute("data-ready", "")),
    );
    const onPopState = () => {
      setArea(getArea());
      setPage(new URLSearchParams(location.search).has("rv"));
    };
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
    setParam("v", String(current + 1));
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

  // Flipping lands where the variants differ: Panel/Cola on their page, En contexto on Inicio with a case open.
  function switchTo(index: number) {
    setCurrent(index);
    setMount((n) => n + 1);
    setPage(index < 2);
    setParam("rv", index < 2 ? "1" : null);
    setArea("inicio");
    setParam("area", null);
  }
  function openPage(open: boolean) {
    if (open === page) return;
    setPage(open);
    // A page of its own: opening it is a history entry, so the back button returns to Inicio.
    const url = new URL(location.href);
    if (open) {
      url.searchParams.set("rv", "1");
      history.pushState(null, "", url);
    } else {
      url.searchParams.delete("rv");
      history.replaceState(null, "", url);
    }
    window.scrollTo(0, 0);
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
    setParam("p", next);
    setMount((n) => n + 1);
  }

  return (
    <>
      <Stage
        key={mount}
        frame={frame}
        current={current}
        role={role}
        cajas={cajas}
        mount={mount}
        page={page && area === "inicio"}
        onPage={openPage}
      />
      <div className="proto-role">
        <label>
          Escenario{" "}
          <select value={role} onChange={(event) => pickRole(event.target.value as Role)}>
            {roles.map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {/* One caja or several: a count the business sets, not a mode. */}
        <label>
          Cajas{" "}
          <select
            value={cajas}
            onChange={(event) => {
              setCajas(Number(event.target.value));
              setParam("c", event.target.value === "1" ? null : event.target.value);
              setMount((n) => n + 1);
            }}
          >
            <option value={1}>1</option>
            <option value={2}>2</option>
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
