import type { CSSProperties } from "react";

export type Accent = `#${string}`;
export function onAccent(accent: Accent) {
  const weights = [0.2126, 0.7152, 0.0722];
  const luminance = weights.reduce((total, weight, index) => {
    const channel = parseInt(accent.slice(1 + index * 2, 3 + index * 2), 16) / 255;
    return (
      total + weight * (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4)
    );
  }, 0);
  return (luminance + 0.05) / 0.05 >= 1.05 / (luminance + 0.05) ? "#000" : "#fff";
}

export function accentStyle(accent: Accent) {
  return { "--seed": accent, "--on-seed": onAccent(accent) } as CSSProperties;
}
