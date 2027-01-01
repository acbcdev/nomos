import { State } from "./page";

const modules = [
  {
    id: "pedidos",
    label: "Pedidos",
    detail: "Ventas, cobros y recibos internos.",
  },
  { id: "mesas", label: "Mesas", detail: "Requiere Pedidos." },
  { id: "encargos", label: "Encargos", detail: "Entregas para otro día. Requiere Pedidos." },
  {
    id: "inventario",
    label: "Inventario",
    detail: "Independiente de Pedidos.",
  },
  { id: "gastos", label: "Gastos", detail: "Registro de gastos del negocio." },
  {
    id: "notas",
    label: "Notas",
    detail: "Apuntes sencillos y recetas escritas.",
  },
] as const;

export function ModuleChoices({
  enabled,
  working,
  onChange,
}: {
  enabled: string[];
  working: boolean;
  onChange: (modules: string[]) => void;
}) {
  return (
    <fieldset className="m-0 mt-7 min-w-0 border-0 p-0 [&_legend]:mb-3 [&_legend]:p-0 [&_legend]:text-base [&_legend]:font-bold">
      <legend>Módulos del negocio</legend>
      <div className="divide-y divide-border border-y border-border">
        {modules.map((item) => {
          const active = enabled.includes(item.id);
          const locked = item.id === "pedidos" && enabled.includes("mesas");
          return (
            <label
              className="flex min-h-14 cursor-pointer items-center gap-3 py-3 transition-colors hover:bg-muted/40"
              key={item.id}
            >
              <input
                type="checkbox"
                className="size-4.5 shrink-0 accent-(--accent-ink)"
                checked={active}
                disabled={working || locked}
                onChange={(event) =>
                  onChange(
                    event.target.checked
                      ? [...enabled, item.id]
                      : enabled.filter((id) => id !== item.id),
                  )
                }
              />
              <span className="min-w-0 flex-1">
                <strong className="block text-[0.9375rem] font-semibold">{item.label}</strong>
                <small className="block text-[0.8125rem] text-muted-foreground">
                  {item.detail}
                </small>
              </span>
              <State tone={active ? "ok" : "none"}>{active ? "Activo" : "Desactivado"}</State>
            </label>
          );
        })}
      </div>
      <p className="mt-3 text-[0.8125rem] text-muted-foreground">
        Habilitar un módulo no concede a nadie permiso para operar. Mesas requiere Pedidos; los
        otros módulos son independientes. Pedidos y Mesas no se desactivan con cuentas o encargos
        abiertos.
      </p>
    </fieldset>
  );
}
