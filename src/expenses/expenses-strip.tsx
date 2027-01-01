import { State } from "@/business/page";
import { Button } from "@/components/ui/button";

export function ExpensesStrip({
  pendingCount,
  online,
  working,
  onSyncAll,
}: {
  pendingCount: number;
  online: boolean;
  working: boolean;
  onSyncAll: () => void;
}) {
  if (online && pendingCount === 0) return null;
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-3">
      {pendingCount > 0 ? (
        <State tone="warn">
          {pendingCount} {pendingCount === 1 ? "gasto" : "gastos"} por sincronizar
          {!online && " · sin conexión"}
        </State>
      ) : (
        <State>Sin conexión. Los gastos nuevos se guardan en este celular.</State>
      )}
      {pendingCount > 0 && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!online || working}
          onClick={onSyncAll}
        >
          {online ? "Sincronizar ahora" : "Sin conexión"}
        </Button>
      )}
    </div>
  );
}
