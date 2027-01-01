import type { TableKind } from "./business-types";

/** Top view of each table type. */
export function TableKindGlyph({ kind }: { kind: TableKind }) {
  const wide = kind === "rectangular" || kind === "sofa";
  return (
    <svg
      viewBox="0 0 32 24"
      aria-hidden="true"
      className="h-6 w-8 fill-none stroke-current [stroke-width:1.5]"
    >
      {kind === "redonda" || kind === "alta" ? (
        <circle cx="16" cy="12" r={kind === "alta" ? 5 : 8} />
      ) : (
        <rect
          x={wide ? 4 : kind === "rectangular4" ? 7 : 9}
          y={kind === "cuadrada" ? 5 : 7}
          width={wide ? 24 : kind === "rectangular4" ? 18 : 14}
          height={kind === "cuadrada" ? 14 : 10}
          rx="2"
        />
      )}
      {kind === "sofa" && <path d="M4 3h24" />}
    </svg>
  );
}
