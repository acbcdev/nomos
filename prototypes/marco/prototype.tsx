import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import "@fontsource-variable/manrope";
import { getArea, type Area } from "./demo";
import { Cuaderno } from "./cuaderno";
import { getSystemTheme, palettes, readPalette, savePalette, subscribeSystemTheme } from "./theme";
import "./base.css";
import "./picker.css";

export function Prototype() {
  const [current, setCurrent] = useState(readPalette);
  const [area, setArea] = useState<Area>(getArea);
  const [offline, setOffline] = useState(false);
  const resolvedTheme = useSyncExternalStore(subscribeSystemTheme, getSystemTheme);
  const picker = useRef<HTMLElement>(null);
  const highlight = useRef<HTMLSpanElement>(null);
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  const focusContent = useRef(false);

  useLayoutEffect(() => {
    const frame = requestAnimationFrame(() =>
      requestAnimationFrame(() => picker.current?.setAttribute("data-ready", "")),
    );
    const onPopState = () => {
      setArea(getArea());
      setCurrent(readPalette());
    };
    window.addEventListener("popstate", onPopState);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("popstate", onPopState);
    };
  }, []);

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme;
  }, [resolvedTheme]);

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
    document.getElementById("main")?.focus({ preventScroll: true });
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
      if (number >= 1 && number <= palettes.length) switchTo(number - 1);
      else if (event.key === "ArrowRight") switchTo((current + 1) % palettes.length);
      else if (event.key === "ArrowLeft")
        switchTo((current - 1 + palettes.length) % palettes.length);
      else return;
      event.preventDefault();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [current]);

  function switchTo(index: number) {
    setCurrent(index);
    savePalette(index);
  }

  return (
    <>
      <Cuaderno
        frame={{
          area,
          variant: current + 1,
          offline,
          resolvedTheme,
          palette: palettes[current],
          palettes,
          onPaletteChange: switchTo,
          onOffline: () => setOffline((value) => !value),
          onNavigate: (next, href) => {
            if (area === next) return;
            history.pushState(null, "", href);
            focusContent.current = true;
            setArea(next);
            window.scrollTo(0, 0);
          },
        }}
      />
      <nav ref={picker} className="proto-picker" aria-label="Prototype variants">
        <span ref={highlight} className="proto-picker-highlight" aria-hidden="true" />
        {palettes.map(({ name }, index) => (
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
      </nav>
    </>
  );
}
