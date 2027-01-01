import type { ReactNode } from "react";
import { BusinessFrame } from "@/business/business-frame";
import { ModuleAccessNotice } from "@/business/module-access";
import { Lede, PageHead, PageLoading } from "@/business/page";
import { InventoryBoard } from "./inventory-board";
import { useInventory } from "./use-inventory";

export function Inventory() {
  const { view, actions, entered, loading, syncing, online, error, sync, discard } = useInventory();

  let body: ReactNode = null;
  if (view) {
    if (!view.business.enabled_modules.includes("inventario"))
      body = <ModuleAccessNotice cause={{ kind: "module-disabled", moduleName: "Inventario" }} />;
    else if (!view.permissions["inventory.write"])
      body = (
        <ModuleAccessNotice
          cause={{
            kind: "no-permission",
            moduleName: "Inventario",
            permissionLabel: "Operar Inventario",
            operator: view.operator,
          }}
        />
      );
    else
      body = <InventoryBoard view={view} actions={actions} online={online} onDiscard={discard} />;
  } else if (loading) body = <PageLoading label="Cargando Inventario…" />;
  else if (!entered) body = <ModuleAccessNotice cause={{ kind: "no-session" }} />;

  return (
    <BusinessFrame
      business={view?.business ?? null}
      permissions={view?.permissions}
      active="inventario"
      operator={view?.operator}
      pending={view ? { count: view.unsent, scope: "negocio", syncing, onSync: sync } : undefined}
    >
      <main
        id="business-content"
        tabIndex={-1}
        className="**:data-[slot=item-card]:my-2 **:data-[slot=item-card]:rounded-lg **:data-[slot=item-card]:px-[13px] **:data-[slot=item-card]:py-2.5 [&_[data-slot=card]_p]:text-[0.875rem] mx-auto w-full max-w-[76rem] px-[clamp(20px,4vw,40px)] pt-4 pb-20 outline-none min-[860px]:pt-8"
      >
        <PageHead eyebrow="Gestión" title="Inventario" className="mb-6!">
          <Lede>Qué hay, qué falta y cómo se movió.</Lede>
        </PageHead>
        {error && (
          <p role="alert" className="mb-4 text-[0.8125rem] text-destructive">
            {error}
          </p>
        )}
        {body}
      </main>
    </BusinessFrame>
  );
}
