export type BusinessNavigationKey =
  | "pedidos"
  | "mesas"
  | "encargos"
  | "inventario"
  | "gastos"
  | "notas"
  | "configuracion";

const links: {
  key: BusinessNavigationKey;
  label: string;
  href: string;
  module: string | null;
  permissions: string[];
}[] = [
  {
    key: "pedidos",
    label: "Pedidos",
    href: "/ventas",
    module: "pedidos",
    permissions: [
      "accounts.write",
      "cash_registers.write",
      "payments.write",
      "payments.review",
      // ponytail: previous names, removed with the last unmigrated screen.
      "orders.write",
      "cash.open",
      "cash.collect",
      "operations.review",
    ],
  },
  {
    key: "mesas",
    label: "Mesas",
    href: "/ventas#mesas",
    module: "mesas",
    permissions: ["tables.write"],
  },
  {
    key: "encargos",
    label: "Encargos",
    href: "/encargos",
    module: "encargos",
    permissions: ["orders.write", "scheduled_orders.write"],
  },
  {
    key: "inventario",
    label: "Inventario",
    href: "/inventario",
    module: "inventario",
    permissions: ["inventory.write"],
  },
  {
    key: "gastos",
    label: "Gastos",
    href: "/gastos",
    module: "gastos",
    permissions: ["expenses.write"],
  },
  {
    key: "notas",
    label: "Notas",
    href: "/notas",
    module: "notas",
    permissions: ["notes.write"],
  },
  {
    key: "configuracion",
    label: "Configuración",
    href: "/configuracion",
    module: null,
    permissions: ["businesses.write", "members.write", "products.write"],
  },
];

export function availableBusinessLinks(
  enabledModules: string[] | undefined,
  permissions?: Record<string, boolean> | null,
) {
  return links.filter((link) => {
    if (link.module && !enabledModules?.includes(link.module)) return false;
    if (!permissions) return link.key === "configuracion";
    return link.permissions.some((permission) => permissions[permission]);
  });
}
