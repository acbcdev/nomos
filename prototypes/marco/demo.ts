import {
  Armchair,
  BookOpenText,
  Boxes,
  House,
  ReceiptText,
  Settings2,
  ShoppingBag,
} from "lucide-react";

export const areas = [
  { id: "inicio", label: "Inicio", icon: House, group: "servicio" },
  { id: "pedidos", label: "Pedidos", icon: ShoppingBag, group: "servicio" },
  { id: "mesas", label: "Mesas", icon: Armchair, group: "servicio" },
  { id: "inventario", label: "Inventario", icon: Boxes, group: "gestion" },
  { id: "gastos", label: "Gastos", icon: ReceiptText, group: "gestion" },
  { id: "notas", label: "Notas", icon: BookOpenText, group: "gestion" },
  { id: "configuracion", label: "Configuración", icon: Settings2, group: "gestion" },
] as const;

export const service = areas.filter(({ group }) => group === "servicio");
export const management = areas.filter(({ group }) => group === "gestion");
export const today = "Jueves 10 de diciembre · Turno de la mañana";

export type Area = (typeof areas)[number]["id"];
export function getArea() {
  const requested = new URLSearchParams(location.search).get("area");
  return areas.find(({ id }) => id === requested)?.id ?? "inicio";
}

export function areaHref(area: Area, variant: number) {
  const url = new URL(location.href);
  url.searchParams.set("v", String(variant));
  if (area === "inicio") url.searchParams.delete("area");
  else url.searchParams.set("area", area);
  url.hash = "";
  return `${url.pathname}${url.search}`;
}

export const accounts = [
  {
    name: "Mesa 04",
    code: "#0142",
    service: "Mesa",
    time: "10:42",
    amount: 48500,
    status: "Por cobrar",
    items: [
      ["2 × Capuchino", 19000],
      ["2 × Tostada de aguacate", 29500],
    ],
  },
  {
    name: "Mostrador",
    code: "#0141",
    service: "Mostrador",
    time: "10:36",
    amount: 22000,
    status: "En preparación",
    items: [["2 × Cold brew", 22000]],
  },
  {
    name: "Mesa 02",
    code: "#0140",
    service: "Mesa",
    time: "10:28",
    amount: 67200,
    status: "En servicio",
    items: [
      ["3 × Latte", 30000],
      ["3 × Croissant", 37200],
    ],
  },
  {
    name: "Mostrador",
    code: "#0139",
    service: "Mostrador",
    time: "10:21",
    amount: 16000,
    status: "Por cobrar",
    items: [
      ["1 × Americano", 7000],
      ["1 × Pan de chocolate", 9000],
    ],
  },
] as const;
export type Account = (typeof accounts)[number];
export const money = (amount: number) => `$\u00a0${new Intl.NumberFormat("es-CO").format(amount)}`;

export const previews = {
  pedidos: {
    description: "Cuentas abiertas de mostrador durante este turno.",
    heading: "Mostrador",
  },
  mesas: { description: "Cuentas abiertas en el salón durante este turno.", heading: "Salón" },
  inventario: {
    description: "Existencias registradas de los insumos de la barra.",
    heading: "Existencias",
    rows: [
      ["Café de la casa", "4,2 kg", "Grano tostado"],
      ["Leche entera", "2 L", "Existencia baja"],
      ["Cacao en polvo", "1,5 kg", "Insumos secos"],
    ],
  },
  gastos: {
    description: "Últimos gastos registrados en Café Laurel.",
    heading: "Gastos recientes",
    rows: [
      ["Compra de panadería", money(86000), "Hoy · 08:24"],
      ["Entrega de lácteos", money(54000), "Ayer · 16:12"],
      ["Bolsas para llevar", money(32000), "Ayer · 10:05"],
    ],
  },
  notas: {
    description: "Apuntes y recetas compartidos con el equipo.",
    heading: "Apuntes recientes",
    rows: [
      ["Preparar el cold brew", "Apunte", "Dejar en infusión desde las 17:00."],
      ["Tostada de aguacate", "Receta", "Versión 3 · Camila Gómez"],
    ],
  },
  configuracion: {
    description: "Identidad del negocio y contexto de este dispositivo.",
    heading: "Café Laurel",
    rows: [
      ["Moneda", "COP", "Peso colombiano"],
      ["Dispositivo", "Mostrador", "Preparado para operar"],
      ["Perfil activo", "Camila Gómez", "Administración"],
    ],
  },
};

export const openTotal = accounts.reduce((total, { amount }) => total + amount, 0);
