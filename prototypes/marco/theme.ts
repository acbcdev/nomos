const systemPreference = matchMedia("(prefers-color-scheme: dark)");

export function getSystemTheme() {
  return systemPreference.matches ? "dark" : "light";
}

export function subscribeSystemTheme(onChange: () => void) {
  systemPreference.addEventListener("change", onChange);
  return () => systemPreference.removeEventListener("change", onChange);
}

// Palettes are a second, independent axis to light/dark. Tokens live in palettes.css.
export const palettes = [
  {
    id: "cuaderno",
    name: "Cuaderno",
    accent: "#24231F",
    swatch: ["#f6f4ed", "#f6f4ed", "#252524"],
  },
  {
    id: "terracota",
    name: "Terracota",
    accent: "#B4532A",
    swatch: ["#f4eee4", "#2b211c", "#2a201b"],
  },
  { id: "salvia", name: "Salvia", accent: "#4E6B57", swatch: ["#f3f4ee", "#e8ece2", "#1e2b23"] },
  {
    id: "porcelana",
    name: "Porcelana",
    accent: "#2F4BB0",
    swatch: ["#ffffff", "#f6f8fb", "#1a2233"],
  },
  { id: "pizarra", name: "Pizarra", accent: "#D08A2E", swatch: ["#f2f3f4", "#23272d", "#1d2024"] },
  { id: "ciruela", name: "Ciruela", accent: "#8C2F55", swatch: ["#f6f0ef", "#3a1e2b", "#2b1b22"] },
  { id: "mostaza", name: "Mostaza", accent: "#D9A21B", swatch: ["#fbf8f0", "#f3ecd8", "#1f1c14"] },
  { id: "bruma", name: "Bruma", accent: "#1F6F78", swatch: ["#eef3f2", "#e1eae8", "#15302f"] },
  { id: "lino", name: "Lino", accent: "#9C6547", swatch: ["#faf8f4", "#ffffff", "#3a3631"] },
  { id: "nube", name: "Nube", accent: "#3567C8", swatch: ["#f7f9fc", "#ffffff", "#2d3846"] },
  { id: "rosa", name: "Rosa", accent: "#B04B5E", swatch: ["#fcf6f5", "#f8ecea", "#3d2c2f"] },
  { id: "menta", name: "Menta", accent: "#23806A", swatch: ["#f5faf7", "#e9f4ee", "#23372f"] },
] as const;
export type Palette = (typeof palettes)[number];
const paletteKey = "nomos:prototype:marco-2:palette";

export function readPalette(): number {
  const fromUrl = parseInt(new URLSearchParams(location.search).get("v") ?? "", 10);
  if (fromUrl >= 1 && fromUrl <= palettes.length) return fromUrl - 1;
  try {
    const stored = palettes.findIndex(({ id }) => id === localStorage.getItem(paletteKey));
    if (stored >= 0) return stored;
  } catch {
    // Default palette without storage.
  }
  return 0;
}

export function savePalette(index: number) {
  try {
    localStorage.setItem(paletteKey, palettes[index].id);
  } catch {
    // Keep the in-memory setting.
  }
}
