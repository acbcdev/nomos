import { LayoutGrid, ShoppingBag } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { BusinessFrame } from "@/business/BusinessFrame";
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
    <div
      className="nomos-shell"
      data-accent={
        (authorization?.snapshot.business as { accent?: string } | undefined)?.accent ?? "menta"
      }
    >
      <main id="business-content" className="sales-main">
        <SalesHeading tables={activeSalesLink === "mesas"} name={business?.name} />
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
    </div>
  );
  const accent = (authorization?.snapshot.business as { accent?: string } | undefined)?.accent;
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

function SalesHeading({ tables, name }: { tables: boolean; name: string | undefined }) {
  return (
    <header className="business-heading">
      <div>
        <p className="eyebrow">
          {tables ? "MESAS / ATENCIÓN EN SALÓN" : "PEDIDOS / MOSTRADOR Y PARA LLEVAR"}
        </p>
        <h1>{name ?? "Ventas"}</h1>
        <p>
          {tables
            ? "Encuentra una mesa y continúa la atención de sus cuentas."
            : "Cuenta, productos y efectivo en un solo recorrido."}
        </p>
      </div>
      <span className="business-mark">
        {tables ? <LayoutGrid aria-hidden="true" /> : <ShoppingBag aria-hidden="true" />}
      </span>
    </header>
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
