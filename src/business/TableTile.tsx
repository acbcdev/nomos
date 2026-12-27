import type { ReactNode } from "react";
import { State } from "./Page";

export type TableState = "free" | "busy" | "bill";
const tones = { free: "none", busy: "ok", bill: "warn" } as const;

// Top-view table drawn with hairlines; the state tints the top, a selection fills it.
function Glyph() {
  const line = "[stroke-width:1.25] [vector-effect:non-scaling-stroke]";
  const seat = `${line} fill-transparent stroke-faint opacity-70 group-data-[state=busy]:stroke-muted-foreground group-data-[state=bill]:stroke-muted-foreground group-data-[state=busy]:opacity-100 group-data-[state=bill]:opacity-100`;
  const top = `${line} fill-transparent stroke-faint transition-colors group-data-[state=busy]:fill-ok/15 group-data-[state=busy]:stroke-ok group-data-[state=bill]:fill-warn/15 group-data-[state=bill]:stroke-warn group-aria-pressed:group-data-[state=busy]:fill-ok group-aria-pressed:group-data-[state=bill]:fill-warn`;
  return (
    <svg viewBox="0 0 64 48" aria-hidden="true" className="block aspect-[4/3] w-[min(6rem,100%)]">
      {[
        [27, 5, 10, 4],
        [27, 39, 10, 4],
        [15, 19, 4, 10],
        [45, 19, 4, 10],
      ].map(([x, y, width, height]) => (
        <rect key={`${x}${y}`} x={x} y={y} width={width} height={height} rx={2} className={seat} />
      ))}
      <rect x="21" y="13" width="22" height="22" rx="3" className={top} />
    </svg>
  );
}

const tile =
  "group grid w-full max-w-32 justify-items-center gap-1 rounded-2xl px-1 pt-3 pb-2.5 text-center transition-[opacity,background-color] duration-200 hover:bg-foreground/5 data-[state=busy]:aria-pressed:bg-ok/20 data-[state=bill]:aria-pressed:bg-warn/20";

/** One block with every table; while one is selected the others step back. */
export function TableFloor({ label, children }: { label: string; children: ReactNode }) {
  return (
    <ul
      aria-label={label}
      className="grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-x-1 gap-y-4 overflow-hidden rounded-lg border border-border bg-[color-mix(in_oklab,var(--seed)_8%,var(--card))] px-2 py-3 [&:has([aria-pressed=true])_[data-state]:not([aria-pressed=true])]:opacity-35"
    >
      {children}
    </ul>
  );
}

export function TableTile({
  name,
  state,
  status,
  value,
  label,
  selected,
  onClick,
  href,
}: {
  name: string;
  state: TableState;
  status: string;
  value?: string;
  label: string;
  selected?: boolean;
  onClick?: () => void;
  href?: string;
}) {
  const body = (
    <>
      <span className="relative grid place-items-center">
        <Glyph />
        <b className="absolute font-serif text-[0.9375rem] font-normal text-muted-foreground group-data-[state=busy]:text-foreground group-data-[state=bill]:text-foreground group-aria-pressed:text-background">
          {name.match(/\S+$/)?.[0].slice(0, 4)}
        </b>
      </span>
      {state === "free" ? (
        <small className="text-xs text-faint">{status}</small>
      ) : (
        <State tone={tones[state]}>{status}</State>
      )}
      {value && <span className="text-xs font-semibold text-foreground tabular-nums">{value}</span>}
    </>
  );
  return (
    <li className="grid place-items-center">
      {href ? (
        <a href={href} className={tile} data-state={state} aria-label={label} title={name}>
          {body}
        </a>
      ) : (
        <button
          type="button"
          className={tile}
          data-state={state}
          aria-pressed={selected}
          aria-label={label}
          title={name}
          onClick={onClick}
        >
          {body}
        </button>
      )}
    </li>
  );
}
