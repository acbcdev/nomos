export const permissions = [
  ["businesses.write", "Configurar negocio"],
  ["members.write", "Gestionar equipo"],
  ["products.write", "Gestionar catálogo"],
  ["tables.write", "Organizar mesas"],
  ["cash_registers.write", "Abrir y cerrar caja"],
  ["payments.write", "Cobrar"],
  ["payments.review", "Revisar cobros"],
  ["accounts.write", "Operar Pedidos"],
  ["orders.write", "Operar Encargos"],
  ["inventory.write", "Operar Inventario"],
  ["inventory.adjust", "Registrar mermas y devoluciones físicas"],
  ["expenses.write", "Operar Gastos"],
  ["notes.write", "Operar Notas"],
  ["costs.read", "Consultar costos"],
] as const;
export type Permission = (typeof permissions)[number][0];
