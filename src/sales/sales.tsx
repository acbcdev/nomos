import { cn } from "cn";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { BusinessFrame } from "@/business/business-frame";
import { ModuleAccessNotice } from "@/business/module-access";
import { Lede, PageHead } from "@/business/page";
import { SalesSections } from "./sales-sections";
import { client, useSales } from "./use-sales";

// Sales screens stack card content and use shorter selects than the other modules.
const salesSurface =
  "**:data-[slot=card]:grid **:data-[slot=card]:gap-[18px] [&_select]:min-h-10! [&_select]:rounded-[10px]! [&_select]:border! [&_select]:border-border! [&_select]:bg-card! [&_select]:px-3! [&_select]:py-2! [&_select]:[font:inherit]! [&_select]:text-inherit!";

export function Sales() {
  const sales = useSales();
  const {
    activeSalesLink,
    actorId,
    authorization,
    business,
    error,
    localPerson,
    notice,
    pendingSalesCount,
    session,
  } = sales;
  if (!client)
    return (
      <main className={salesSurface}>
        <Alert data-tone="error">
          <AlertTitle>Backend sin configurar</AlertTitle>
          <AlertDescription>
            Configura Supabase en <code>.env.local</code>.
          </AlertDescription>
        </Alert>
      </main>
    );
  const content = (
    <>
      <main
        id="business-content"
        tabIndex={-1}
        className={cn(
          salesSurface,
          "mx-auto grid w-full max-w-[76rem] gap-5 px-[clamp(20px,4vw,40px)] pt-4 pb-14 outline-none min-[860px]:pt-8",
        )}
      >
        <SalesHeading tables={activeSalesLink === "mesas"} />
        <SessionPrompt
          signedIn={Boolean(session)}
          hasBusiness={Boolean(business)}
          ready={Boolean(authorization && actorId)}
        />
        {business && authorization && actorId && <SalesSections sales={sales} />}
        {notice && (
          <Alert role="status" data-tone="success">
            <AlertDescription>{notice}</AlertDescription>
          </Alert>
        )}
        {error && (
          <Alert role="alert" data-tone="error">
            <AlertTitle>Revisa la venta</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
      </main>
    </>
  );
  const accent =
    business?.accent ??
    (authorization?.snapshot.business as { accent?: string } | undefined)?.accent;
  return (
    <BusinessFrame
      business={business ? { ...business, accent } : null}
      permissions={localPerson?.permissions}
      active={activeSalesLink}
      operator={localPerson?.email}
      device={authorization?.name}
      pending={business && actorId ? { count: pendingSalesCount, scope: "ventas" } : undefined}
    >
      {content}
    </BusinessFrame>
  );
}

function SalesHeading({ tables }: { tables: boolean }) {
  return (
    <PageHead eyebrow="Servicio" title={tables ? "Mesas" : "Pedidos"} className="mb-6">
      <Lede>
        {tables
          ? "Encuentra una mesa y continúa la atención de sus cuentas."
          : "Cuenta, productos y efectivo en un solo recorrido."}
      </Lede>
    </PageHead>
  );
}

function SessionPrompt({
  signedIn,
  hasBusiness,
  ready,
}: {
  signedIn: boolean;
  hasBusiness: boolean;
  ready: boolean;
}) {
  if (!hasBusiness) {
    return (
      <ModuleAccessNotice
        cause={
          signedIn
            ? { kind: "no-business" }
            : {
                kind: "no-session",
                detail:
                  "Inicia sesión o entra con tu PIN local para abrir caja y registrar ventas.",
              }
        }
      />
    );
  }
  if (!ready) {
    return (
      <ModuleAccessNotice
        cause={{
          kind: "no-device",
          detail:
            "Prepara el turno e inicia sesión con PIN en Configuración → Dispositivos antes de vender.",
        }}
      />
    );
  }
  return null;
}
