import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { BusinessFrame } from "@/business/BusinessFrame";
import { Lede, PageHead } from "@/business/page";
import { SalesSections } from "./SalesSections";
import { client, useSales } from "./use-sales";
import "./sales.css";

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
      <main className="sales-main">
        <Alert data-tone="error">
          <AlertTitle>Backend sin configurar</AlertTitle>
          <AlertDescription>
            Inicia Supabase local y ejecuta <code>pnpm backend:env</code>.
          </AlertDescription>
        </Alert>
      </main>
    );
  const content = (
    <>
      <main
        id="business-content"
        tabIndex={-1}
        className="sales-main mx-auto grid w-full max-w-[76rem] gap-5 px-[clamp(20px,4vw,40px)] pt-4 pb-14 outline-none min-[860px]:pt-8"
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
  return (
    <>
      {!hasBusiness && (
        <section className="business-card">
          <h2>Inicia sesión para vender</h2>
          <Button
            onClick={() => {
              window.location.href = "/configuracion#dispositivos";
            }}
          >
            Preparar o iniciar sesión local
          </Button>
        </section>
      )}
      {signedIn && hasBusiness && !ready && (
        <Alert>
          <AlertTitle>Celular sin sesión local</AlertTitle>
          <AlertDescription>
            Prepara este celular e inicia sesión con PIN antes de vender.{" "}
            <a href="/configuracion#dispositivos">Ir a Configuración → Dispositivos</a>
          </AlertDescription>
        </Alert>
      )}
    </>
  );
}
