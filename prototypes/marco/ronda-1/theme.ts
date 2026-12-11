export type Theme = "light" | "dark" | "system";
const themeKey = "nomos:prototype:marco:theme";
const systemPreference = matchMedia("(prefers-color-scheme: dark)");

export function readTheme(): Theme {
  try {
    const stored = localStorage.getItem(themeKey);
    if (stored === "light" || stored === "dark") return stored;
  } catch {
    // The preview also works without browser storage.
  }
  return "system";
}

export function saveTheme(theme: Theme) {
  try {
    localStorage.setItem(themeKey, theme);
  } catch {
    // Keep the in-memory setting.
  }
}

export function getSystemTheme() {
  return systemPreference.matches ? "dark" : "light";
}

export function subscribeSystemTheme(onChange: () => void) {
  systemPreference.addEventListener("change", onChange);
  return () => systemPreference.removeEventListener("change", onChange);
}
