import { Card } from "@/components/ui/card";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { CircleAlert } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { createBackendClient, getSession } from "@/backend/client";
import { useOnline } from "@/lib/use-online";
import { attempt } from "@/lib/utils";
import {
  readBusiness,
  savedBusiness,
  type BusinessCopy,
  type ReadClient,
} from "@/sync/read-business";
import { BusinessCatalog } from "./business-catalog";
import { BusinessFrame } from "./business-frame";
import { Lede, PageHead, PageLoading } from "./page";
import { BusinessSettings } from "./business-settings";
import { PaymentSettingsCard } from "./payment-settings";
import { BusinessTables } from "./business-tables";
import { BusinessTeam } from "./business-team";
import type { BusinessTable, Feedback, FloorArea, TableKind } from "./business-types";
import type { Permission } from "./permissions";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const client = url && key ? createBackendClient(url, key) : null;

function messageOf(cause: unknown) {
  return cause instanceof Error ? cause.message : "No se pudo completar el cambio.";
}

/** The business of whoever signed in: fresh from the server, or the saved copy without connection. */
async function loadBusiness(client: ReadClient, userId: string) {
  const own = await client.from("members").select("business_id").eq("user_id", userId);
  const businessId = own.data?.[0]?.business_id;
  if (businessId) return readBusiness(client, businessId);
  if (!own.error) return null;
  const saved = await savedBusiness(userId);
  if (saved) return saved;
  throw new Error(own.error.message);
}

/** Signing in and creating a business both happen at the front door. */
function NoBusiness() {
  return (
    <Card>
      <h2>Entra a tu negocio</h2>
      <p>
        <a className="underline underline-offset-2" href="/entrar">
          Entra con tu correo
        </a>{" "}
        para abrir tu negocio o crear uno.
      </p>
    </Card>
  );
}

function ConsultAccess() {
  return (
    <Card>
      <h2>Acceso de consulta</h2>
      <p>
        No tienes permisos de configuración, equipo ni catálogo. Una persona autorizada puede
        asignarlos desde esta pantalla.
      </p>
    </Card>
  );
}

function SectionNav({ sections }: { sections: [boolean, string, string][] }) {
  return (
    <nav className="mb-2 flex flex-wrap gap-0.5" aria-label="Secciones disponibles">
      {sections.map(
        ([show, href, label]) =>
          show && (
            <a
              key={label}
              href={href}
              className="inline-flex min-h-11 items-center rounded-lg px-3.5 text-[0.8125rem] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              {label}
            </a>
          ),
      )}
    </nav>
  );
}

const tablesOf = (copy: BusinessCopy): BusinessTable[] =>
  copy.tables
    .filter((table) => !table.removed_at)
    .map((table) => ({
      id: table.id!,
      name: table.name!,
      status: "available",
      area: table.area,
      kind: table.shape as TableKind,
      grid_col: table.grid_col,
      grid_row: table.grid_row,
    }));

function Feedbacks({ notice, error }: { notice: string; error: string }) {
  return (
    <div className="mt-4 grid gap-4 empty:hidden">
      {notice && (
        <Alert role="status" data-tone="success">
          <AlertTitle>Guardado</AlertTitle>
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      )}
      {error && (
        <Alert role="alert" data-tone="error">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>No se pudo guardar</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
    </div>
  );
}

function BackendMissing() {
  return (
    <main className="mx-auto w-full max-w-[76rem] p-6">
      <Alert data-tone="error">
        <AlertTitle>Backend sin configurar</AlertTitle>
        <AlertDescription>
          Configura Supabase en <code>.env.local</code>.
        </AlertDescription>
      </Alert>
    </main>
  );
}

export function BusinessSetup() {
  const [session, setSession] = useState<Session | null>();
  const [copy, setCopy] = useState<BusinessCopy | null>();
  /** Changes on every load, so the forms start again from what the server has. */
  const [loads, setLoads] = useState(0);
  const [accent, setAccent] = useState<string>();
  const online = useOnline();
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const userId = session?.user.id;
  const saved = useRef(false);

  const show = useCallback((next: BusinessCopy | null) => {
    setCopy(next);
    setAccent(undefined);
    setLoads((count) => count + 1);
  }, []);

  // The browser looks for the section of a link before the business has loaded, and finds nothing.
  useEffect(() => {
    if (loads === 1) document.getElementById(window.location.hash.slice(1))?.scrollIntoView?.();
  }, [loads]);

  async function reload() {
    if (client && userId) show(await loadBusiness(client, userId));
  }

  useEffect(() => {
    if (!client) return;
    let alive = true;
    void getSession(client)
      .then((next) => {
        if (alive) setSession(next);
      })
      .catch((cause: unknown) => {
        if (alive) setError(messageOf(cause));
      });
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, next) => {
      if (alive) {
        setSession(next);
        if (!next) setCopy(undefined);
      }
    });
    return () => {
      alive = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!client || !userId) return;
    void loadBusiness(client, userId)
      .then(show)
      .catch((cause: unknown) => setError(messageOf(cause)));
  }, [userId, show]);

  async function perform(task: () => Promise<void>) {
    setWorking(true);
    const failure = await attempt(async () => {
      saved.current = false;
      await task();
      // A rejected change keeps what was typed in the form.
      if (saved.current) await reload();
    });
    if (failure) setError(messageOf(failure.cause));
    setWorking(false);
  }

  if (!client) return <BackendMissing />;

  const business = copy?.business;
  const me = copy?.members.find((member) => member.user_id === userId);
  const can = (permission: Permission) => Boolean(me?.permissions!.includes(permission));
  const configure = can("businesses.write");
  const team = can("members.write");
  const catalog = can("products.write");
  const floor = Boolean(
    business?.modules!.includes("mesas") &&
    business.modules!.includes("pedidos") &&
    can("tables.write"),
  );
  function confirm(message: string) {
    setNotice(message);
    if (message) saved.current = true;
  }
  const feedback: Feedback = { working, perform, fail: setError, confirm };
  return (
    <BusinessFrame
      business={
        business
          ? {
              name: business.name!,
              enabled_modules: business.modules!,
              accent: business.accent!,
            }
          : null
      }
      permissions={Object.fromEntries(me?.permissions!.map((id) => [id, true]) ?? [])}
      active="configuracion"
      previewPalette={accent}
      operator={me?.name ?? session?.user.email}
    >
      <main
        id="business-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-[76rem] px-[clamp(20px,4vw,40px)] pt-4 pb-14 outline-none min-[860px]:pt-8"
      >
        <PageHead eyebrow="Gestión" title="Configuración" className="mb-6">
          <Lede>Los módulos habilitan espacios. Los permisos autorizan acciones por persona.</Lede>
        </PageHead>
        {session === null || copy === null ? (
          <NoBusiness />
        ) : (
          !copy && !error && <PageLoading label="Cargando la configuración…" />
        )}
        {copy && business && (
          <>
            <SectionNav
              sections={[
                [configure, "#business-settings", "Negocio"],
                [floor, "#business-tables", "Mesas"],
                [team, "#business-team", "Equipo"],
                [catalog, "#business-catalog", "Catálogo"],
              ]}
            />
            {configure && (
              <>
                <BusinessSettings
                  key={`settings-${loads}`}
                  client={client}
                  business={{ ...business, accent: accent ?? business.accent }}
                  currencyLocked={copy.payments.length > 0}
                  feedback={feedback}
                  onAccentChange={setAccent}
                />
                <PaymentSettingsCard
                  key={`payments-${loads}`}
                  client={client}
                  business={business}
                  feedback={feedback}
                />
              </>
            )}
            {floor && (
              <BusinessTables
                client={client}
                businessId={copy.id}
                tables={tablesOf(copy)}
                areas={business.areas as FloorArea[]}
                isOnline={online}
                feedback={feedback}
                // Every change reloads the business, which brings the new floor.
                onTablesChange={() => {}}
                onAreasChange={() => {}}
              />
            )}
            {team && (
              <BusinessTeam
                client={client}
                businessId={copy.id}
                members={copy.members}
                userId={userId}
                feedback={feedback}
              />
            )}
            {catalog && (
              <BusinessCatalog
                client={client}
                business={business}
                products={copy.products}
                feedback={feedback}
              />
            )}
            {!configure && !team && !catalog && !floor && <ConsultAccess />}
          </>
        )}
        <Feedbacks notice={notice} error={error} />
      </main>
    </BusinessFrame>
  );
}
