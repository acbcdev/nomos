import { ChevronLeft, ChevronRight } from "lucide-react";
import { when, type Expense } from "./data";

// Shared by the round-4 pagers. Gastos per day over a whole list: a day split across pages reads «1 de 3».
export function dayTotals(list: Expense[]) {
  const totals: Record<string, number> = {};
  for (const x of list) totals[when(x.at).day] = (totals[when(x.at).day] ?? 0) + 1;
  return totals;
}

// 1 … 4 5 6 … 12: first, last and the neighbours of the current page.
function pageList(current: number, pages: number) {
  const keep = [...new Set([0, pages - 1, current - 1, current, current + 1])]
    .filter((n) => n >= 0 && n < pages)
    .sort((a, b) => a - b);
  return keep.flatMap((n, i) => (i && n - keep[i - 1] > 1 ? ["…", n] : [n]));
}

export function PageNumbers({
  current,
  pages,
  go,
}: {
  current: number;
  pages: number;
  go: (page: number) => void;
}) {
  return (
    <ol className="g-pages">
      {pageList(current, pages).map((n, i) => (
        <li key={`${n}-${i}`}>
          {n === "…" ? (
            <span aria-hidden="true">…</span>
          ) : (
            <button
              type="button"
              aria-label={`Página ${Number(n) + 1}`}
              aria-current={n === current ? "page" : undefined}
              onClick={() => go(Number(n))}
            >
              {Number(n) + 1}
            </button>
          )}
        </li>
      ))}
    </ol>
  );
}

export function Step({
  dir,
  disabled,
  onClick,
}: {
  dir: "prev" | "next";
  disabled: boolean;
  onClick: () => void;
}) {
  const Icon = dir === "prev" ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      className="n-icon"
      aria-label={dir === "prev" ? "Más recientes" : "Más antiguos"}
      disabled={disabled}
      onClick={onClick}
    >
      <Icon size={18} aria-hidden="true" />
    </button>
  );
}

export function SizeSelect({
  value,
  options,
  unit,
  onChange,
}: {
  value: number;
  options: readonly number[];
  unit: string;
  onChange: (n: number) => void;
}) {
  return (
    <label className="g-size">
      <span>Mostrar</span>
      <select
        className="i-in"
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      >
        {options.map((n) => (
          <option key={n} value={n}>
            {n} {unit}
          </option>
        ))}
      </select>
    </label>
  );
}
