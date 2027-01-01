import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { readAccent, saveAccent, type Accent } from "./accent";
import { IdentityPreview } from "./identity-preview";
import { getArea, type Area } from "./demo";
import "@fontsource-variable/manrope";
import { getSystemTheme, readTheme, saveTheme, subscribeSystemTheme } from "./theme";
import "./workspace.css";
import "./theme.css";
import "./layouts.css";
import "./identity.css";
import "./picker.css";

const variants = [
  { name: "Tinta", identity: "tinta", defaultAccent: "#782948" },
  { name: "Trama", identity: "trama", defaultAccent: "#245D50" },
  { name: "Corte", identity: "corte", defaultAccent: "#2848D6" },
] as const;

function initialVariant() {
  const requested = parseInt(new URLSearchParams(location.search).get("v") ?? "", 10);
  return requested >= 1 && requested <= variants.length ? requested - 1 : 0;
}

export function Prototype() {
  const [current, setCurrent] = useState(initialVariant);
  const [remount, setRemount] = useState(0);
  const [area, setArea] = useState<Area>(getArea);
  const [offline, setOffline] = useState(false);
  const [accent, setAccent] = useState(readAccent);
  const [theme, setTheme] = useState(readTheme);
  const systemTheme = useSyncExternalStore(subscribeSystemTheme, getSystemTheme);
  const picker = useRef<HTMLElement>(null);
  const highlight = useRef<HTMLSpanElement>(null);
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  const focusContent = useRef(false);
  const { identity, defaultAccent } = variants[current];

  useLayoutEffect(() => {
    const node = picker.current;
    const frame = requestAnimationFrame(() => {
      requestAnimationFrame(() => node?.setAttribute("data-ready", ""));
    });
    const onPopState = () => {
      setArea(getArea());
      setCurrent(initialVariant());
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
    const url = new URL(location.href);
    url.searchParams.set("v", String(current + 1));
    history.replaceState(null, "", url);
    window.addEventListener("resize", moveHighlight);
    return () => window.removeEventListener("resize", moveHighlight);
  }, [current]);

  useLayoutEffect(() => {
    if (!focusContent.current) return;
    document.getElementById("marco-content")?.focus({ preventScroll: true });
    focusContent.current = false;
  }, [area]);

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
      else if (event.key === "r" || event.key === "R") setRemount((value) => value + 1);
      else return;
      event.preventDefault();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [current]);

  function switchTo(index: number) {
    setCurrent(index);
    setRemount((value) => value + 1);
  }

  return (
    <>
      <IdentityPreview
        key={`${current}:${remount}`}
        area={area}
        variant={current + 1}
        offline={offline}
        theme={theme}
        resolvedTheme={theme === "system" ? systemTheme : theme}
        onThemeChange={(value) => {
          setTheme(value);
          saveTheme(value);
        }}
        accent={accent}
        defaultAccent={defaultAccent}
        identity={identity}
        onAccentChange={(value: Accent | null) => {
          setAccent(value);
          saveAccent(value);
        }}
        onOffline={() => setOffline((value) => !value)}
        onNavigate={(next, href) => {
          if (area === next) return;
          history.pushState(null, "", href);
          focusContent.current = true;
          setArea(next);
          window.scrollTo(0, 0);
        }}
      />
      <nav className="proto-picker" aria-label="Prototype variants">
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
          onClick={() => setRemount((value) => value + 1)}
        >
          ↻
        </button>
      </nav>
    </>
  );
}
