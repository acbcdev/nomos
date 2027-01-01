import { render, screen } from "@testing-library/react";
import { beforeEach, expect, test } from "vitest";
import { setLocalActiveUser } from "@/devices/local-authorization";
import { BusinessFrame } from "./business-frame";

const business = { name: "Café Laurel", enabled_modules: ["gastos"], accent: "ciruela" };
const permissions = { "expenses.write": true };
const palette = () => document.documentElement.dataset.palette;

beforeEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.palette;
  window.matchMedia = (() => ({
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
});

function show(props: Partial<Parameters<typeof BusinessFrame>[0]> = {}) {
  return render(
    <BusinessFrame business={null} active="gastos" {...props}>
      contenido
    </BusinessFrame>,
  );
}

test("la siguiente pantalla empieza con el menú y los colores de la anterior", () => {
  show({ business, permissions }).unmount();
  expect(palette()).toBe("ciruela");
  expect(localStorage.getItem("nomos-palette")).toBe("ciruela");
  show();
  expect(screen.getByRole("link", { name: "Gastos" })).toBeInTheDocument();
});

test("una paleta que solo se está probando no se recuerda", () => {
  show({ business, permissions, previewPalette: "menta" });
  expect(palette()).toBe("menta");
  expect(localStorage.getItem("nomos-palette")).toBe("ciruela");
});

test("cuando entra otra persona no ve el menú de la anterior", () => {
  setLocalActiveUser("cafe", "camila");
  show({ business, permissions }).unmount();
  setLocalActiveUser("cafe", "andres");
  show();
  expect(screen.queryByRole("link", { name: "Gastos" })).not.toBeInTheDocument();
  expect(localStorage.getItem("nomos-palette")).toBe("ciruela");
});
