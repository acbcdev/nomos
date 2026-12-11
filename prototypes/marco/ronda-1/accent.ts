import type { CSSProperties } from "react";

export type Accent = `#${string}`;
const storageKey = "nomos:prototype:marco:accent";

export function normalizeAccent(value: string): Accent | null {
  const match = /^#?([a-f0-9]{3}|[a-f0-9]{6})$/i.exec(value.trim());
  if (!match) return null;
  const digits = match[1].toUpperCase();
  return `#${digits.length === 3 ? [...digits].map((digit) => digit.repeat(2)).join("") : digits}`;
}

export function readAccent(): Accent | null {
  try {
    return normalizeAccent(localStorage.getItem(storageKey) ?? "");
  } catch {
    return null;
  }
}

export function saveAccent(accent: Accent | null) {
  try {
    if (accent) localStorage.setItem(storageKey, accent);
    else localStorage.removeItem(storageKey);
  } catch {
    // The preview still works when the browser blocks storage.
  }
}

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
