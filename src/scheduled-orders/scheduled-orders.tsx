import { useEffect, useState, type ReactNode } from "react";
import { BusinessFrame } from "@/business/business-frame";
import { ModuleAccessNotice } from "@/business/module-access";
import { Lede, PageHead, PageLoading } from "@/business/page";
import { OrderBoard } from "./order-board";
import { useOrders } from "./use-orders";

/** The time, so that a screen left open does not offer hours that already passed. */
function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

export function ScheduledOrders() {
  const { view, actions, entered, loading, syncing, online, error, sync, discard } = useOrders();
  const now = useNow();

  let body: ReactNode = null;
  if (view && actions) {
    if (!view.business.enabled_modules.includes("encargos"))
      body = <ModuleAccessNotice cause={{ kind: "module-disabled", moduleName: "Encargos" }} />;
    else if (!view.permissions["orders.write"])
      body = (
        <ModuleAccessNotice
          cause={{
            kind: "no-permission",
            moduleName: "Encargos",
            permissionLabel: "Operar Encargos",
            operator: view.operator,
          }}
        />
      );
    else
      body = (
        <OrderBoard view={view} actions={actions} online={online} now={now} onDiscard={discard} />
      );
  } else if (loading) body = <PageLoading label="Cargando encargos…" />;
  else if (!entered) body = <ModuleAccessNotice cause={{ kind: "no-session" }} />;

  return (
    <BusinessFrame
      business={view?.business ?? null}
      permissions={view?.permissions}
      active="encargos"
      operator={view?.operator}
      pending={view ? { count: view.unsent, scope: "negocio", syncing, onSync: sync } : undefined}
    >
      <main
        id="business-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-[76rem] px-[clamp(20px,4vw,40px)] pt-4 pb-16 outline-none min-[860px]:pt-8"
      >
        <PageHead eyebrow="Servicio" title="Encargos" className="mb-10!">
          <Lede>Pedidos para preparar y entregar otro día.</Lede>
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
