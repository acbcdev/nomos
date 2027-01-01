import { useEffect, useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { BusinessFrame } from "@/business/business-frame";
import { ModuleAccessNotice } from "@/business/module-access";
import { SalesDesk } from "./sales-desk";
import { client } from "@/sync/use-business";
import { useSales, type SalesState } from "./use-sales";

export function Sales() {
  const sales = useSales();
  const { business, ctx, loading, member, pendingSalesCount } = sales;
  if (!client)
    return (
      <main>
        <Alert data-tone="error">
          <AlertTitle>Backend sin configurar</AlertTitle>
          <AlertDescription>
            Configura Supabase en <code>.env.local</code>.
          </AlertDescription>
        </Alert>
      </main>
    );
  return (
    <BusinessFrame
      business={business}
      permissions={Object.fromEntries(member?.permissions.map((id) => [id, true]) ?? [])}
      active="pedidos"
      operator={member?.email}
      pending={
        ctx
          ? {
              count: pendingSalesCount,
              scope: "ventas",
              syncing: sales.syncing,
              onSync: () => void sales.syncSales(),
            }
          : undefined
      }
    >
      <main
        id="business-content"
        tabIndex={-1}
        className="mx-auto grid w-full max-w-[76rem] gap-5 px-[clamp(20px,4vw,40px)] pt-4 pb-20 outline-none"
      >
        {ctx ? (
          <SalesDesk sales={sales} ctx={ctx} />
        ) : loading ? (
          <p role="status" className="text-muted-foreground">
            Cargando el turno…
          </p>
        ) : (
          <ModuleAccessNotice
            cause={{
              kind: "no-session",
              detail: "Entra con tu correo o tu PIN para abrir caja y registrar ventas.",
            }}
          />
        )}
        <Toast sales={sales} />
      </main>
    </BusinessFrame>
  );
}

/** What just happened, where the thumb is. An error stays until it is dismissed. */
function Toast({ sales }: { sales: SalesState }) {
  const { error, notice, dismiss } = sales;
  const [seen, setSeen] = useState("");
  useEffect(() => {
    if (!notice || error) return;
    const timer = setTimeout(dismiss, 4000);
    return () => clearTimeout(timer);
  }, [notice, error, dismiss]);
  const text = error && error !== seen ? error : notice;
  return (
    <div className="pointer-events-none fixed inset-x-4 bottom-20 z-60 grid justify-items-center">
      {text && (
        <p
          role={text === error ? "alert" : "status"}
          className="pointer-events-auto flex max-w-md items-center gap-3 rounded-lg bg-foreground px-4 py-2 text-[0.875rem] text-background shadow-lg"
        >
          {text}
          {text === error && (
            <button
              type="button"
              className="min-h-11 font-semibold underline underline-offset-[3px]"
              onClick={() => {
                setSeen(error);
                dismiss();
              }}
            >
              Cerrar
            </button>
          )}
        </p>
      )}
    </div>
  );
}
