import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { InventoryItemSnapshot } from "./storage";

type Entry = {
  operation_id: string;
  item_id: string;
  item_name: string;
  movement_kind: string;
  quantity_base: number | null;
  operational_day: string;
};
type Adjustment = {
  operation_id: string;
  item_id: string;
  item_name: string;
  kind: string;
  quantity: number;
  reason: string;
  created_at: string;
};

const entryNames: Record<string, string> = { purchase: "Compra", manual_entry: "Entrada manual" };
const adjustmentNames: Record<string, string> = {
  loss: "Merma",
  surplus: "Sobrante",
  return: "Devolución física",
};
const dateFormat = new Intl.DateTimeFormat("es", { dateStyle: "medium", timeZone: "UTC" });

export function InventoryHistory({
  open,
  onOpenChange,
  item,
  items,
  entries,
  adjustments,
  online,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item?: InventoryItemSnapshot;
  items: InventoryItemSnapshot[];
  entries: Entry[];
  adjustments: Adjustment[];
  online: boolean;
}) {
  const unitFor = (id: string) => items.find((candidate) => candidate.id === id)?.base_unit ?? "";
  const recentEntries = item ? entries.filter((entry) => entry.item_id === item.id) : entries;
  const recentAdjustments = item
    ? adjustments.filter((row) => row.item_id === item.id)
    : adjustments;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl [&_h3]:text-[0.9375rem] [&_h3]:font-bold [&_li]:grid [&_li]:gap-0.5 [&_li]:rounded-lg [&_li]:border [&_li]:border-border [&_li]:px-[11px] [&_li]:py-2 [&_section>p]:text-[0.75rem] [&_section>p]:text-muted-foreground [&_time]:text-[0.75rem] [&_time]:text-muted-foreground [&_ul]:mt-1.5 [&_ul]:grid [&_ul]:gap-[5px]">
        <DialogHeader>
          <DialogTitle>{item?.name ?? "Movimientos de Inventario"}</DialogTitle>
          <DialogDescription>
            {item
              ? `Saldo confirmado: ${item.quantity_on_hand} ${item.base_unit}.`
              : "Entradas y ajustes físicos confirmados."}
          </DialogDescription>
        </DialogHeader>
        {!online && (
          <p className="rounded-lg px-[11px] py-2 text-(--warn)">
            Estás sin conexión. El historial puede no estar disponible o no incluir los últimos
            movimientos.
          </p>
        )}
        <section aria-label="Historial de entradas">
          <h3>Entradas</h3>
          {recentEntries.length ? (
            <ul>
              {recentEntries.map((entry) => (
                <li key={entry.operation_id}>
                  <strong>
                    {item ? (entryNames[entry.movement_kind] ?? "Entrada") : entry.item_name}
                  </strong>
                  <span>
                    {!item && `${entryNames[entry.movement_kind] ?? "Entrada"} · `}
                    {entry.quantity_base === null
                      ? "Cantidad desconocida"
                      : `${entry.quantity_base} ${unitFor(entry.item_id)}`}
                  </span>
                  <time dateTime={entry.operational_day}>
                    {dateFormat.format(new Date(entry.operational_day))}
                  </time>
                </li>
              ))}
            </ul>
          ) : (
            <p>No hay entradas confirmadas disponibles.</p>
          )}
        </section>
        <section aria-label="Historial de ajustes">
          <h3>Ajustes físicos</h3>
          {recentAdjustments.length ? (
            <ul>
              {recentAdjustments.map((row) => (
                <li key={row.operation_id}>
                  <strong>{item ? (adjustmentNames[row.kind] ?? "Ajuste") : row.item_name}</strong>
                  <span>
                    {!item && `${adjustmentNames[row.kind] ?? "Ajuste"} · `}
                    {row.quantity} {unitFor(row.item_id)} · {row.reason}
                  </span>
                  <time dateTime={row.created_at}>
                    {dateFormat.format(new Date(row.created_at))}
                  </time>
                </li>
              ))}
            </ul>
          ) : (
            <p>No hay ajustes físicos disponibles.</p>
          )}
        </section>
      </DialogContent>
    </Dialog>
  );
}
