// What the frame showed last, kept so the next screen starts with the same colors and menu instead
// of showing them once the business arrives. localStorage: it has to be there for the first paint.

export type FrameView = {
  business: { name: string; enabled_modules: string[] };
  permissions?: Record<string, boolean> | null;
  operator?: string | null;
  device?: string | null;
};

const viewKey = "nomos-frame";
/** index.html reads this key before anything is painted. */
const paletteKey = "nomos-palette";

export function rememberedFrame(): FrameView | null {
  return JSON.parse(localStorage.getItem(viewKey) ?? "null") as FrameView | null;
}

export function rememberFrame(view: string) {
  localStorage.setItem(viewKey, view);
}

/** Someone else works on this device now. The palette stays: it belongs to the business. */
export function forgetFrame() {
  localStorage.removeItem(viewKey);
}

export function rememberPalette(palette: string) {
  localStorage.setItem(paletteKey, palette);
}
