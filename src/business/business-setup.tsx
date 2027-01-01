import { Card } from "@/components/ui/card";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { CircleAlert } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { createBackendClient, getSession } from "@/backend/client";
import { DeviceSettings } from "@/devices/device-settings";
import { useOnline } from "@/lib/use-online";
import { attempt } from "@/lib/utils";
import { BusinessCatalog } from "./business-catalog";
import { BusinessFrame } from "./business-frame";
import { Lede, PageHead } from "./page";
import { BusinessSettings } from "./business-settings";
import { PaymentSettingsCard } from "./payment-settings";
import { BusinessTables } from "./business-tables";
import { BusinessTeam } from "./business-team";
import type {
  BackendClient,
  Business,
  BusinessTable,
  DeviceSyncStatus,
  Feedback,
  Member,
  Product,
} from "./business-types";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const client = url && key ? createBackendClient(url, key) : null;

type Access = { configure: boolean; team: boolean; catalog: boolean };
const noAccess: Access = { configure: false, team: false, catalog: false };

function messageOf(cause: unknown) {
  return cause instanceof Error ? cause.message : "No se pudo completar el cambio.";
}

function SignIn({ client, feedback }: { client: BackendClient; feedback: Feedback }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  async function authenticate(create: boolean, event?: FormEvent) {
    event?.preventDefault();
    await feedback.perform(async () => {
      feedback.fail("");
      feedback.confirm("");
      const result = create
        ? await client.auth.signUp({ email, password })
        : await client.auth.signInWithPassword({ email, password });
      if (result.error) feedback.fail(result.error.message);
      else
        feedback.confirm(
          create
            ? "Cuenta creada. Si la confirmación está activa, abre el correo y luego inicia sesión."
            : "Sesión iniciada.",
        );
    });
  }

  return (
    <Card>
      <h2>Inicia sesión</h2>
      <p>Esta configuración se guarda en el negocio y su equipo.</p>
      <form onSubmit={(event) => void authenticate(false, event)}>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="business-email">Correo</FieldLabel>
            <Input
              id="business-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="business-password">Contraseña</FieldLabel>
            <Input
              id="business-password"
              type="password"
              autoComplete="current-password"
              minLength={8}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </Field>
          <div className="flex items-center gap-3">
            <Button type="submit" disabled={feedback.working}>
              Iniciar sesión
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={feedback.working}
              onClick={() => void authenticate(true)}
            >
              Crear cuenta
            </Button>
          </div>
        </FieldGroup>
      </form>
    </Card>
  );
}

function CreateBusiness({
  client,
  feedback,
  onCreated,
}: {
  client: BackendClient;
  feedback: Feedback;
  onCreated: (business: Business) => void;
}) {
  const [name, setName] = useState("");

  async function createBusiness(event: FormEvent) {
    event.preventDefault();
    await feedback.perform(async () => {
      feedback.fail("");
      const { data, error: createError } = await client.rpc("create_test_business", {
        p_name: name.trim(),
      });
      if (createError) {
        feedback.fail(createError.message);
        return;
      }
      feedback.confirm(`Negocio creado: ${data}`);
      const { data: row } = await client
        .from("test_businesses")
        .select("*")
        .eq("id", data)
        .single();
      if (row) onCreated(row);
    });
  }

  return (
    <Card>
      <h2>Crea el negocio</h2>
      <p>
        La persona que lo crea recibe permisos iniciales de configuración, equipo, catálogo y
        operación.
      </p>
      <form onSubmit={(event) => void createBusiness(event)}>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="new-business-name">Nombre del negocio</FieldLabel>
            <Input
              id="new-business-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={120}
              required
            />
          </Field>
          <Button type="submit" disabled={feedback.working}>
            Crear negocio
          </Button>
        </FieldGroup>
      </form>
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

function isConsultOnly(
  access: Access,
  permissions: Record<string, boolean>,
  canManageTables: boolean,
) {
  return (
    !access.configure &&
    !access.team &&
    !access.catalog &&
    !canManageTables &&
    !permissions["devices.authorize"] &&
    !permissions["devices.revoke"]
  );
}

function SectionNav({ access, showTables }: { access: Access; showTables: boolean }) {
  return (
    <nav className="mb-2 flex flex-wrap gap-0.5" aria-label="Secciones disponibles">
      {[
        [access.configure, "#business-settings", "Negocio"],
        [showTables, "#business-tables", "Mesas"],
        [access.team, "#business-team", "Equipo"],
        [access.catalog, "#business-catalog", "Catálogo"],
        [true, "#dispositivos", "Dispositivos"],
      ].map(
        ([show, href, label]) =>
          show && (
            <a
              key={label as string}
              href={href as string}
              className="inline-flex min-h-11 items-center rounded-lg px-3.5 text-[0.8125rem] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              {label}
            </a>
          ),
      )}
    </nav>
  );
}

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
  const [session, setSession] = useState<Session | null>(null);
  const [business, setBusiness] = useState<Business | null>(null);
  const [loads, setLoads] = useState(0);
  const [access, setAccess] = useState(noAccess);
  const online = useOnline();
  const [members, setMembers] = useState<Member[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [tables, setTables] = useState<BusinessTable[]>([]);
  const [pendingDevices, setPendingDevices] = useState<DeviceSyncStatus[]>([]);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [myPermissions, setMyPermissions] = useState<Record<string, boolean>>({});

  function showBusiness(row: Business, granted: Access) {
    setBusiness(row);
    setLoads((count) => count + 1);
    setAccess(granted);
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
        if (!next) setBusiness(null);
      }
    });
    return () => {
      alive = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!client || !session) return;
    let alive = true;
    void (async () => {
      setError("");
      const { data: memberRows, error: memberError } = await client
        .from("business_members")
        .select("business_id,permissions")
        .eq("user_id", session?.user.id)
        .limit(1);
      if (memberError) throw memberError;
      if (!memberRows?.length) {
        if (alive) setBusiness(null);
        return;
      }
      const row = memberRows[0];
      const { data: businessRow, error: businessError } = await client
        .from("test_businesses")
        .select("*")
        .eq("id", row.business_id)
        .single();
      if (businessError) throw businessError;
      const granted = row.permissions as Record<string, boolean>;
      if (!alive) return;
      showBusiness(businessRow, {
        configure: !!granted["business.configure"],
        team: !!granted["team.manage"],
        catalog: !!granted["catalog.manage"],
      });
      setMyPermissions(granted);
      if (granted["team.manage"]) {
        const { data, error: teamError } = await client.rpc("list_business_members", {
          p_business_id: row.business_id,
        });
        if (teamError) throw teamError;
        if (alive) setMembers(data as Member[]);
      }
      if (granted["business.configure"]) {
        const { data, error: syncError } = await client.rpc("list_business_device_sync_status", {
          p_business_id: row.business_id,
        });
        if (syncError) throw syncError;
        if (alive) setPendingDevices(data as DeviceSyncStatus[]);
      }
      const { data: productRows, error: productError } = await client
        .from("business_products")
        .select("*")
        .eq("business_id", row.business_id)
        .order("created_at");
      if (productError) throw productError;
      if (alive) setProducts(productRows);
      if (
        businessRow.enabled_modules.includes("mesas") &&
        businessRow.enabled_modules.includes("pedidos") &&
        granted["tables.write"]
      ) {
        const { data: tableRows, error: tableError } = await client.rpc("list_business_tables", {
          p_business_id: row.business_id,
        });
        if (tableError) throw tableError;
        if (alive) setTables(tableRows as BusinessTable[]);
      } else if (alive) {
        setTables([]);
      }
    })().catch((cause: unknown) => {
      if (alive) setError(messageOf(cause));
    });
    return () => {
      alive = false;
    };
  }, [session, notice]);

  async function refreshPendingDevices() {
    if (!client || !business || !access.configure) return;
    const { data, error: syncError } = await client.rpc("list_business_device_sync_status", {
      p_business_id: business.id,
    });
    if (syncError) setError(syncError.message);
    else setPendingDevices(data);
  }

  async function perform(task: () => Promise<void>) {
    setWorking(true);
    const failure = await attempt(task);
    if (failure)
      setError(failure.cause instanceof Error ? failure.cause.message : String(failure.cause));
    setWorking(false);
  }

  if (!client) return <BackendMissing />;

  const canManageTables = Boolean(
    business?.enabled_modules.includes("mesas") &&
    business.enabled_modules.includes("pedidos") &&
    myPermissions["tables.write"],
  );
  const feedback: Feedback = { working, perform, fail: setError, confirm: setNotice };
  return (
    <BusinessFrame
      business={business}
      permissions={myPermissions}
      active="configuracion"
      operator={session?.user.email}
    >
      <>
        <main
          id="business-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-[76rem] px-[clamp(20px,4vw,40px)] pt-4 pb-14 outline-none min-[860px]:pt-8"
        >
          <PageHead eyebrow="Gestión" title="Configuración" className="mb-6">
            <Lede>
              Los módulos habilitan espacios. Los permisos autorizan acciones por persona.
            </Lede>
          </PageHead>
          {!session && <SignIn client={client} feedback={feedback} />}
          {session && !business && (
            <CreateBusiness
              client={client}
              feedback={feedback}
              onCreated={(row) => showBusiness(row, { configure: true, team: true, catalog: true })}
            />
          )}
          {business && (
            <>
              <SectionNav access={access} showTables={canManageTables} />
              {access.configure && (
                <BusinessSettings
                  client={client}
                  business={business}
                  loads={loads}
                  pendingDevices={pendingDevices}
                  feedback={feedback}
                  onPendingDevices={setPendingDevices}
                  onAccentChange={(accent) => setBusiness({ ...business, accent })}
                />
              )}
              {access.configure && <PaymentSettingsCard client={client} businessId={business.id} />}
              {canManageTables && (
                <BusinessTables
                  client={client}
                  businessId={business.id}
                  tables={tables}
                  areas={business.floor_areas ?? []}
                  onAreasChange={(floor_areas) => setBusiness({ ...business, floor_areas })}
                  isOnline={online}
                  feedback={feedback}
                  onTablesChange={setTables}
                />
              )}
              {access.team && (
                <BusinessTeam
                  client={client}
                  business={business}
                  members={members}
                  userId={session?.user.id}
                  feedback={feedback}
                  onMemberChange={(member) =>
                    setMembers((rows) =>
                      rows.map((item) => (item.user_id === member.user_id ? member : item)),
                    )
                  }
                />
              )}
              {access.catalog && (
                <BusinessCatalog
                  client={client}
                  business={business}
                  products={products}
                  feedback={feedback}
                />
              )}
              {isConsultOnly(access, myPermissions, canManageTables) && <ConsultAccess />}
            </>
          )}
          <DeviceSettings
            client={client}
            business={business}
            userId={session?.user.id}
            permissions={myPermissions}
            onDevicesChanged={() => void refreshPendingDevices()}
          />
          <Feedbacks notice={notice} error={error} />
        </main>
      </>
    </BusinessFrame>
  );
}
