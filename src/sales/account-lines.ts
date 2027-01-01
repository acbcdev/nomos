import { ZERO, type Line } from "./sales-model";

export const amountOf = (line: Line) => BigInt(line.line_total_minor_units);
export const unitsOf = (line: Line) => line.quantity ?? 1;
export const sum = (lines: Line[]) => lines.reduce((total, line) => total + amountOf(line), ZERO);

/** Starting point of a split: whole units, dearest first, each to whichever side owes less. */
export function halves(lines: Line[]) {
  const picked: Record<string, number> = {};
  let stays = 0;
  let leaves = 0;
  lines
    .flatMap((line) => {
      const units = unitsOf(line);
      const price = Number(amountOf(line)) / units;
      return Array.from({ length: units }, () => ({ id: line.id, price }));
    })
    .sort((a, b) => b.price - a.price)
    .forEach(({ id, price }) => {
      if (stays <= leaves) stays += price;
      else {
        leaves += price;
        picked[id] = (picked[id] ?? 0) + 1;
      }
    });
  return picked;
}
