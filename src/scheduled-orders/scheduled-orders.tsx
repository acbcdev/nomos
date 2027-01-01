import { useEffect, useState, type ReactNode } from "react";
import { createBackendClient, getSession } from "@/backend/client";
import { BusinessFrame } from "@/business/business-frame";
import type { Product } from "@/business/business-types";
import { ModuleAccessNotice, type ModuleAccessCause } from "@/business/module-access";
import { Lede, PageHead } from "@/business/page";
import { getLocalActiveUser, readLocalAuthorizations } from "@/devices/local-authorization";
import { homeDeviceId } from "@/home/read-home";
import { useOnline } from "@/lib/use-online";
import { cashOnly, readPaymentSettings, type PaymentSettings } from "@/sales/payment-methods";
import { OrderBoard } from "./order-board";
import type { OrderBusiness, ScheduledOrder } from "./order-model";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const client = url && key ? createBackendClient(url, key) : null;

type Loaded = {
  business: (OrderBusiness & { name: string; accent: string; enabled_modules: string[] }) | null;
  permissions: Record<string, boolean> | null;
  actorId: string | null;
  operator: string | null;
  device: string | null;
  orders: ScheduledOrder[];
  products: Product[];
  cashOpen: boolean;
  payment: PaymentSettings;
  blocked: ModuleAccessCause | null;
};

const nothing: Loaded = {
  business: null,
  permissions: null,
  actorId: null,
  operator: null,
  device: null,
  orders: [],
  products: [],
  cashOpen: false,
  payment: cashOnly,
  blocked: null,
};

async function load(deviceId: string): Promise<Loaded> {
  const session = client && (await getSession(client));
  if (!client || !session) return { ...nothing, blocked: { kind: "no-session" } };
  const membership = await client
    .from("business_members")
    .select("business_id,permissions")
    .eq("user_id", session.user.id)
    .limit(1)
    .maybeSingle();
  if (membership.error) throw membership.error;
  if (!membership.data) return { ...nothing, blocked: { kind: "no-business" } };
  const businessId = membership.data.business_id;
  const profile = await client
    .from("test_businesses")
    .select("id,name,currency,locale,time_zone,accent,enabled_modules")
    .eq("id", businessId)
    .single();
  if (profile.error) throw profile.error;
  const authorization = (await readLocalAuthorizations()).find(
    (item) => item.businessId === businessId && item.deviceId === deviceId,
  );
  const activeId = getLocalActiveUser(businessId);
  const actor =
    authorization?.status === "authorized" && authorization.expiresAt > Date.now()
      ? authorization.authorizedUsers.find(({ id }) => id === activeId)
      : undefined;
  const permissions =
    actor?.permissions ?? (membership.data.permissions as Record<string, boolean>);
  const context = {
    ...nothing,
    business: profile.data,
    permissions,
    actorId: actor?.id ?? null,
    operator: actor?.email ?? session.user.email ?? null,
    device: authorization?.name ?? null,
  };
  if (!profile.data.enabled_modules.includes("encargos"))
    return { ...context, blocked: { kind: "module-disabled", moduleName: "Encargos" } };
  if (!permissions["scheduled_orders.write"])
    return {
      ...context,
      blocked: {
        kind: "no-permission",
        moduleName: "Encargos",
        permissionLabel: "Operar Encargos",
        operator: context.operator,
        device: context.device,
      },
    };
  if (!actor) return { ...context, blocked: { kind: "no-device" } };
  const args = { p_business_id: businessId };
  const [orders, products, cash] = await Promise.all([
    client.rpc("list_business_scheduled_orders", args),
    client.from("business_products").select("*").eq("business_id", businessId).order("name"),
    client.rpc("get_open_business_cash", args),
  ]);
  const failed = orders.error ?? products.error ?? cash.error;
  if (failed) throw failed;
  return {
    ...context,
    orders: orders.data as unknown as ScheduledOrder[],
    products: products.data ?? [],
    cashOpen: Boolean(cash.data?.length),
    payment: await readPaymentSettings(client, businessId),
  };
}

export function ScheduledOrders() {
  const online = useOnline();
  const [deviceId] = useState(homeDeviceId);
  const [revision, setRevision] = useState(0);
  const [loaded, setLoaded] = useState<Loaded>();
  const [error, setError] = useState("");
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    let alive = true;
    load(deviceId).then(
      (result) => {
        if (!alive) return;
        setLoaded(result);
        setNow(new Date());
        setError("");
      },
      () => alive && setError("No se pudieron cargar los encargos. Revisa la conexión."),
    );
    return () => {
      alive = false;
    };
  }, [deviceId, online, revision]);

  let body: ReactNode = null;
  if (loaded?.blocked) body = <ModuleAccessNotice cause={loaded.blocked} />;
  else if (client && loaded?.business && loaded.actorId)
    body = (
      <OrderBoard
        client={client}
        business={loaded.business}
        products={loaded.products}
        orders={loaded.orders}
        cashOpen={loaded.cashOpen}
        payment={loaded.payment}
        canCollect={Boolean(loaded.permissions?.["cash.collect"])}
        actorId={loaded.actorId}
        deviceId={deviceId}
        online={online}
        now={now}
        onRefresh={() => setRevision((count) => count + 1)}
      />
    );
  else if (!error)
    body = (
      <p role="status" className="text-muted-foreground">
        Cargando encargos…
      </p>
    );

  return (
    <BusinessFrame
      business={loaded?.business ?? null}
      permissions={loaded?.permissions}
      active="encargos"
      operator={loaded?.operator}
      device={loaded?.device}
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
