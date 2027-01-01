import { time, type HomeView } from "./home-view";

export type Notice = {
  title: string;
  description: string;
  tone: "warn" | "info";
  action?: { label: string; run: () => void };
};

const operationNames: Record<string, string> = {
  account: "Cuenta",
  item: "Producto en una cuenta",
  payment: "Cobro",
  refund: "Reembolso",
  cash: "Caja",
  order: "Encargo",
  expense: "Gasto",
  inventory: "Inventario",
};

export function getHomeNotices(
  data: HomeView,
  online: boolean,
  error: string,
  onSync: () => void,
  onDiscard: (id: string) => void,
) {
  const notices: Notice[] = data.rejected.map((operation) => ({
    title: `${operationNames[operation.type.split(".")[0]!] ?? "Operación"} sin registrar`,
    description: `${time(operation.recordedAt, data.business)} · ${operation.error}`,
    tone: "warn",
    action: { label: "Descartar", run: () => onDiscard(operation.id) },
  }));
  if (!online)
    notices.push({
      title: "Sin conexión",
      description:
        "Los datos guardados en este celular pueden no reflejar los últimos cambios del negocio.",
      tone: "warn",
    });
  if (error)
    notices.push({
      title: "No se pudo actualizar",
      description: `Ves lo último guardado en este celular. ${error}`,
      tone: "warn",
      action: online ? { label: "Reintentar", run: onSync } : undefined,
    });
  if (data.pending)
    notices.push({
      title: `${data.pending} ${data.pending === 1 ? "operación pendiente" : "operaciones pendientes"}`,
      description: "Siguen guardadas en este celular hasta sincronizar.",
      tone: "info",
      action: online && !error ? { label: "Sincronizar ahora", run: onSync } : undefined,
    });
  return notices;
}
