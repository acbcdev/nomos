import type { Kind } from "../inicio/seating";

export type Look = "silla" | "bistro" | "encajada";

// Table tops, shared by the three chair styles. viewBox is 64x48, centered on (32, 24).
const tops: Record<Kind, [x: number, y: number, w: number, h: number, rx: number]> = {
  redonda: [19, 11, 26, 26, 13],
  cuadrada: [20, 12, 24, 24, 6],
  rectangular: [13, 13, 38, 22, 6],
  rectangular4: [16, 13, 32, 22, 6],
  sofa: [19, 17, 26, 14, 5],
  alta: [22, 14, 20, 20, 10],
};

// Where each chair sits and which way its back points (0 = up).
type Seat = [x: number, y: number, turn: number];
const seats: Record<Kind, Seat[]> = {
  redonda: [
    [32, 7, 0],
    [32, 41, 180],
  ],
  cuadrada: [
    [32, 7.5, 0],
    [32, 40.5, 180],
    [15.5, 24, 270],
    [48.5, 24, 90],
  ],
  rectangular: [
    [23, 8, 0],
    [41, 8, 0],
    [23, 40, 180],
    [41, 40, 180],
    [8, 24, 270],
    [56, 24, 90],
  ],
  rectangular4: [
    [24.5, 8, 0],
    [39.5, 8, 0],
    [24.5, 40, 180],
    [39.5, 40, 180],
  ],
  sofa: [
    [32, 9, 0],
    [32, 39, 180],
  ],
  alta: [
    [16, 24, 270],
    [48, 24, 90],
  ],
};

function Chair({ look, kind }: { look: Look; kind: Kind }) {
  if (kind === "sofa")
    // A bench: long back and two cushions.
    return (
      <>
        <rect className="mt-back" x={-17} y={-7.5} width={34} height={4.5} rx={2.25} />
        <rect className="mt-seat" x={-16} y={-2} width={15.5} height={7} rx={2.5} />
        <rect className="mt-seat" x={0.5} y={-2} width={15.5} height={7} rx={2.5} />
      </>
    );
  if (look === "silla")
    return (
      <>
        <rect className="mt-back" x={-6} y={-5.5} width={12} height={3} rx={1.5} />
        <rect className="mt-seat" x={-5} y={-1.5} width={10} height={6.5} rx={2.5} />
      </>
    );
  if (look === "bistro")
    return (
      <>
        <path className="mt-arc" d="M-6.2 0A6.5 6.5 0 0 1 6.2 0" />
        <circle className="mt-seat" cx={0} cy={1} r={4} />
      </>
    );
  return null;
}

export function MesaGlyph({ kind, look }: { kind: Kind; look: Look }) {
  const [x, y, width, height, rx] = tops[kind];
  return (
    <svg className="g" viewBox="0 0 64 48" aria-hidden="true">
      {seats[kind].map(([cx, cy, turn]) => (
        <g key={`${cx}-${cy}`} transform={`translate(${cx} ${cy}) rotate(${turn})`}>
          {look === "encajada" ? (
            // Half of each seat tucks under the table top.
            <rect
              className="mt-seat"
              x={kind === "sofa" ? -15 : -6.5}
              y={kind === "sofa" ? 0 : -2}
              width={kind === "sofa" ? 30 : 13}
              height={13}
              rx={6.5}
            />
          ) : (
            <Chair look={look} kind={kind} />
          )}
        </g>
      ))}
      <rect className="mt-top" x={x} y={y} width={width} height={height} rx={rx} />
    </svg>
  );
}
