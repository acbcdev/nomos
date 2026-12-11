import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { Check, CircleAlert, PackagePlus, Save, Users } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { createBackendClient, getSessionOrCreateAnonymous } from "@/backend/client";
import { DeviceSettings } from "@/devices/DeviceSettings";
import { inventoryStorage } from "@/inventory/storage";
import { BusinessFrame } from "./BusinessFrame";
import { currencyScale, decimalSeparator, formatMinorUnits, parseMinorUnits } from "./money";
import "./business.css";
import { attempt, now } from "@/lib/utils";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const client = url && key ? createBackendClient(url, key) : null;
const currencies = Intl.supportedValuesOf("currency");
const modules = [
  {
    id: "pedidos",
    label: "Pedidos",
    detail: "Ventas, cobros y recibos internos.",
  },
  { id: "mesas", label: "Mesas", detail: "Requiere Pedidos." },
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
const permissions = [
  ["business.configure", "Configurar negocio"],
  ["team.manage", "Gestionar equipo"],
  ["catalog.manage", "Gestionar catálogo"],
  ["devices.authorize", "Autorizar o renovar celulares"],
  ["devices.revoke", "Revocar o declarar celulares perdidos"],
  ["operations.review", "Revisar operaciones"],
  ["cash.open", "Abrir y preparar caja"],
  ["cash.collect", "Cobrar en efectivo"],
  ["orders.write", "Operar Pedidos"],
  ["tables.write", "Operar Mesas"],
  ["inventory.write", "Operar Inventario"],
  ["inventory.adjust", "Registrar mermas y devoluciones físicas"],
  ["expenses.write", "Operar Gastos"],
  ["notes.write", "Operar Notas"],
  ["costs.read", "Consultar costos"],
] as const;
type Permission = (typeof permissions)[number][0];
type CashEntryMode = "exact" | "received";
type PaymentTiming = "before_service" | "after_service";
type RefundMode = "disabled" | "total_only" | "total_and_items";
type Business = {
  id: string;
  name: string;
  accent: string;
  currency: string;
  locale: string;
  time_zone: string;
  operational_day_start: string;
  enabled_modules: string[];
  first_amount_at: string | null;
  offline_margin_hours: number;
  offline_hard_limit_hours: number;
  cash_entry_mode: CashEntryMode;
  counter_payment_timing: PaymentTiming;
  takeout_payment_timing: PaymentTiming;
  refund_mode: RefundMode;
  counter_service_tracking: boolean;
  takeout_service_tracking: boolean;
};
type Member = {
  user_id: string;
  email: string | null;
  permissions: Partial<Record<Permission, boolean>>;
};
type Product = {
  id: string;
  name: string;
  price_minor_units: number | string;
  sale_mode: string;
  active: boolean;
};
type DeviceSyncStatus = {
  device_id: string;
  name: string;
  synced_revision: number;
  required_revision: number;
};

function messageOf(cause: unknown) {
  return cause instanceof Error ? cause.message : "No se pudo completar el cambio.";
}
function priceInput(amount: bigint, currency: string, locale: string) {
  const scale = currencyScale(currency, locale);
  const factor = 10n ** BigInt(scale);
  const whole = amount / factor;
  if (!scale) return whole.toString();
  return `${whole}${decimalSeparator(locale)}${(amount % factor).toString().padStart(scale, "0")}`;
}

export function BusinessSetup() {
  const [session, setSession] = useState<Session | null>(null);
  const [business, setBusiness] = useState<Business | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [pendingDevices, setPendingDevices] = useState<DeviceSyncStatus[]>([]);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newBusinessName, setNewBusinessName] = useState("");
  const [memberEmail, setMemberEmail] = useState("");
  const [productName, setProductName] = useState("");
  const [productPrice, setProductPrice] = useState("");
  const [productId, setProductId] = useState<string | null>(null);
  const [saleMode, setSaleMode] = useState("quantity");
  const [cashEntryMode, setCashEntryMode] = useState<"exact" | "received">("received");
  const [counterPaymentTiming, setCounterPaymentTiming] = useState<PaymentTiming>("after_service");
  const [takeoutPaymentTiming, setTakeoutPaymentTiming] = useState<PaymentTiming>("after_service");
  const [refundMode, setRefundMode] = useState<RefundMode>("disabled");
  const [counterServiceTracking, setCounterServiceTracking] = useState(true);
  const [takeoutServiceTracking, setTakeoutServiceTracking] = useState(true);
  const [pendingModules, setPendingModules] = useState<string[]>([]);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [canConfigure, setCanConfigure] = useState(false);
  const [canManageTeam, setCanManageTeam] = useState(false);
  const [canManageCatalog, setCanManageCatalog] = useState(false);
  const [myPermissions, setMyPermissions] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!client) return;
    let alive = true;
    void getSessionOrCreateAnonymous(client)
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
      setBusiness(businessRow);
      setPendingModules(businessRow.enabled_modules);
      setCashEntryMode(businessRow.cash_entry_mode);
      setCounterPaymentTiming(businessRow.counter_payment_timing);
      setTakeoutPaymentTiming(businessRow.takeout_payment_timing);
      setRefundMode(businessRow.refund_mode);
      setCounterServiceTracking(businessRow.counter_service_tracking);
      setTakeoutServiceTracking(businessRow.takeout_service_tracking);
      setCanConfigure(!!granted["business.configure"]);
      setCanManageTeam(!!granted["team.manage"]);
      setCanManageCatalog(!!granted["catalog.manage"]);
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
        .select("id,name,price_minor_units,sale_mode,active")
        .eq("business_id", row.business_id)
        .order("created_at");
      if (productError) throw productError;
      if (alive) setProducts(productRows);
    })().catch((cause: unknown) => {
      if (alive) setError(messageOf(cause));
    });
    return () => {
      alive = false;
    };
  }, [session, notice]);

  async function refreshPendingDevices() {
    if (!client || !business || !canConfigure) return;
    const { data, error: syncError } = await client.rpc("list_business_device_sync_status", {
      p_business_id: business.id,
    });
    if (syncError) setError(syncError.message);
    else setPendingDevices(data);
  }

  async function authenticate(create: boolean, event?: FormEvent) {
    event?.preventDefault();
    if (!client) return;
    setWorking(true);
    const failure = await attempt(async () => {
      setError("");
      setNotice("");
      const result = create
        ? await client.auth.signUp({ email, password })
        : await client.auth.signInWithPassword({ email, password });
      if (result.error) setError(result.error.message);
      else
        setNotice(
          create
            ? "Cuenta creada. Si la confirmación está activa, abre el correo y luego inicia sesión."
            : "Sesión iniciada.",
        );
    });
    if (failure)
      setError(failure.cause instanceof Error ? failure.cause.message : String(failure.cause));
    setWorking(false);
  }

  async function createBusiness(event: FormEvent) {
    event.preventDefault();
    if (!client) return;
    setWorking(true);
    const failure = await attempt(async () => {
      setError("");
      const { data, error: createError } = await client.rpc("create_test_business", {
        p_name: newBusinessName.trim(),
      });
      if (createError) setError(createError.message);
      else {
        setNotice(`Negocio creado: ${data}`);
        const { data: row } = await client
          .from("test_businesses")
          .select("*")
          .eq("id", data)
          .single();
        if (row) {
          setBusiness(row);
          setPendingModules(row.enabled_modules);
          setCashEntryMode(row.cash_entry_mode);
          setCounterPaymentTiming(row.counter_payment_timing);
          setTakeoutPaymentTiming(row.takeout_payment_timing);
          setRefundMode(row.refund_mode);
          setCounterServiceTracking(row.counter_service_tracking);
          setTakeoutServiceTracking(row.takeout_service_tracking);
          setCanConfigure(true);
          setCanManageTeam(true);
          setCanManageCatalog(true);
        }
      }
    });
    if (failure)
      setError(failure.cause instanceof Error ? failure.cause.message : String(failure.cause));
    setWorking(false);
  }

  async function saveSettings(event: FormEvent) {
    event.preventDefault();
    if (!client || !business || !canConfigure) return;
    if (pendingModules.includes("mesas") && !pendingModules.includes("pedidos")) {
      setError("Mesas requiere Pedidos. Activa Pedidos antes de guardar.");
      return;
    }
    if (business.enabled_modules.includes("inventario") && !pendingModules.includes("inventario")) {
      const pendingInventory = await inventoryStorage.pending(business.id);
      if (pendingInventory.length) {
        setError(
          `No se puede desactivar Inventario mientras este celular tiene ${pendingInventory.length} entrada(s) pendiente(s). Sincronízalas primero.`,
        );
        return;
      }
    }
    const form = new FormData(event.currentTarget as HTMLFormElement);
    const name = String(form.get("business-name") ?? "");
    const accent = String(form.get("accent") ?? business.accent);
    const currency = String(form.get("currency") ?? business.currency);
    const locale = String(form.get("locale") ?? business.locale);
    const timeZone = String(form.get("time-zone") ?? business.time_zone);
    const dayStart = String(form.get("day-start") ?? "00:00");
    const margin = Number(form.get("offline-margin"));
    const hardLimit = Number(form.get("offline-hard-limit"));
    const sensitiveChanged =
      currency !== business.currency ||
      locale !== business.locale ||
      timeZone !== business.time_zone ||
      dayStart !== business.operational_day_start.slice(0, 5) ||
      pendingModules.join("|") !== business.enabled_modules.join("|") ||
      margin !== business.offline_margin_hours ||
      hardLimit !== business.offline_hard_limit_hours ||
      cashEntryMode !== business.cash_entry_mode ||
      counterPaymentTiming !== business.counter_payment_timing ||
      takeoutPaymentTiming !== business.takeout_payment_timing ||
      refundMode !== business.refund_mode ||
      counterServiceTracking !== business.counter_service_tracking ||
      takeoutServiceTracking !== business.takeout_service_tracking;
    setWorking(true);
    const failure = await attempt(async () => {
      setError("");
      setNotice("");
      if (sensitiveChanged) {
        const status = await client.rpc("list_business_device_sync_status", {
          p_business_id: business.id,
        });
        if (status.error) {
          setError(status.error.message);
          return;
        }
        const pending = status.data as DeviceSyncStatus[];
        setPendingDevices(pending);
        if (pending.length) {
          setError(
            `Cambio sensible bloqueado. Sincroniza o declara perdidos estos celulares: ${pending.map((item) => item.name).join(", ")}.`,
          );
          return;
        }
      }
      const { error: saveError } = await client.rpc("update_business_configuration", {
        p_business_id: business.id,
        p_name: name,
        p_accent: accent,
        p_currency: currency,
        p_locale: locale,
        p_time_zone: timeZone,
        p_day_start: dayStart,
        p_enabled_modules: pendingModules,
        p_margin_hours: margin,
        p_hard_limit_hours: hardLimit,
        p_cash_mode: cashEntryMode,
        p_counter_timing: counterPaymentTiming,
        p_takeout_timing: takeoutPaymentTiming,
        p_refund_mode: refundMode,
        p_counter_service_tracking: counterServiceTracking,
        p_takeout_service_tracking: takeoutServiceTracking,
      });
      if (saveError) setError(saveError.message);
      else
        setNotice(
          "Configuración del negocio guardada. Los celulares deben sincronizar antes de operar con las reglas nuevas.",
        );
    });
    if (failure)
      setError(failure.cause instanceof Error ? failure.cause.message : String(failure.cause));
    setWorking(false);
  }

  async function addMember(event: FormEvent) {
    event.preventDefault();
    if (!client || !business) return;
    setWorking(true);
    const failure = await attempt(async () => {
      setError("");
      const { error: addError } = await client.rpc("add_business_member_by_email", {
        p_business_id: business.id,
        p_email: memberEmail.trim(),
      });
      if (addError) setError(addError.message);
      else {
        setMemberEmail("");
        setNotice("Persona añadida. Asigna sus permisos antes de que opere.");
      }
    });
    if (failure)
      setError(failure.cause instanceof Error ? failure.cause.message : String(failure.cause));
    setWorking(false);
  }

  async function changePermission(member: Member, permission: Permission, value: boolean) {
    if (!client || !business) return;
    const next = { ...member.permissions, [permission]: value };
    setMembers((rows) =>
      rows.map((item) => (item.user_id === member.user_id ? { ...item, permissions: next } : item)),
    );
    setWorking(true);
    const failure = await attempt(async () => {
      const { error: updateError } = await client.rpc("set_business_member_permissions", {
        p_business_id: business.id,
        p_user_id: member.user_id,
        p_permissions: next,
      });
      if (updateError) {
        setError(updateError.message);
        setNotice(String(now()));
      } else setNotice("Permiso actualizado.");
    });
    if (failure)
      setError(failure.cause instanceof Error ? failure.cause.message : String(failure.cause));
    setWorking(false);
  }

  async function saveProduct(event: FormEvent) {
    event.preventDefault();
    if (!client || !business) return;
    const scale = currencyScale(business.currency, business.locale);
    const minor = parseMinorUnits(productPrice, scale, decimalSeparator(business.locale));
    if (minor === null) {
      setError(`Escribe un importe válido con máximo ${scale} decimales.`);
      return;
    }
    setWorking(true);
    const failure = await attempt(async () => {
      setError("");
      const { error: saveError } = await client.rpc("save_business_product", {
        p_business_id: business.id,
        p_product_id: productId,
        p_name: productName.trim(),
        p_price_minor_units: minor.toString(),
        p_sale_mode: saleMode,
        p_active: true,
      });
      if (saveError) setError(saveError.message);
      else {
        setProductName("");
        setProductPrice("");
        setProductId(null);
        setNotice(
          productId
            ? "Producto actualizado."
            : "Producto guardado. Su precio queda visible en el catálogo.",
        );
      }
    });
    if (failure)
      setError(failure.cause instanceof Error ? failure.cause.message : String(failure.cause));
    setWorking(false);
  }

  if (!client)
    return (
      <main className="business-main">
        <Alert data-tone="error">
          <AlertTitle>Backend sin configurar</AlertTitle>
          <AlertDescription>
            Inicia Supabase local y ejecuta <code>pnpm backend:env</code>.
          </AlertDescription>
        </Alert>
      </main>
    );

  const currencyNames = business && new Intl.DisplayNames([business.locale], { type: "currency" });
  const content = (
    <div className="nomos-shell business-shell" data-accent={business?.accent ?? "menta"}>
      <main id="business-content" className="business-main">
        <header className="business-heading">
          <div>
            <p className="eyebrow">CONFIGURACIÓN / EQUIPO / DISPOSITIVOS</p>
            <h1>Un negocio, con sus reglas.</h1>
            <p>Los módulos habilitan espacios. Los permisos autorizan acciones por persona.</p>
          </div>
          {business && (
            <span className="business-mark" data-accent={business.accent} aria-hidden="true">
              {business.name.slice(0, 1).toUpperCase()}
            </span>
          )}
        </header>
        {!session && (
          <section className="business-card">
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
                <div className="business-actions">
                  <Button type="submit" disabled={working}>
                    Iniciar sesión
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={working}
                    onClick={() => void authenticate(true)}
                  >
                    Crear cuenta
                  </Button>
                </div>
              </FieldGroup>
            </form>
          </section>
        )}
        {session && !business && (
          <section className="business-card">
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
                    value={newBusinessName}
                    onChange={(event) => setNewBusinessName(event.target.value)}
                    maxLength={120}
                    required
                  />
                </Field>
                <Button type="submit" disabled={working}>
                  Crear negocio
                </Button>
              </FieldGroup>
            </form>
          </section>
        )}
        {business && (
          <>
            <nav className="business-nav" aria-label="Secciones disponibles">
              {canConfigure && <a href="#business-settings">Negocio</a>}
              {canManageTeam && <a href="#business-team">Equipo</a>}
              {canManageCatalog && <a href="#business-catalog">Catálogo</a>}
              <a href="#dispositivos">Dispositivos</a>
            </nav>
            {canConfigure && (
              <form
                id="business-settings"
                className="business-card"
                onSubmit={(event) => void saveSettings(event)}
              >
                <input type="hidden" name="accent" value={business.accent} />
                <div className="business-section-title">
                  <div>
                    <p className="eyebrow">01 / NEGOCIO</p>
                    <h2>Identidad y operación</h2>
                  </div>
                  <div>
                    <Button type="submit" disabled={working}>
                      <Save data-icon="inline-start" aria-hidden="true" />
                      Guardar cambios
                    </Button>
                  </div>
                </div>
                {pendingDevices.length > 0 && (
                  <Alert role="status">
                    <AlertTitle>Celulares sin la configuración vigente</AlertTitle>
                    <AlertDescription>
                      Los cambios sensibles esperan sincronización.{" "}
                      {pendingDevices.map((item) => item.name).join(", ")}. Para excluir un celular
                      perdido, decláralo en <a href="#dispositivos">Dispositivos</a>.
                    </AlertDescription>
                  </Alert>
                )}
                <div className="business-form-grid">
                  <Field>
                    <FieldLabel htmlFor="business-name">Nombre</FieldLabel>
                    <Input
                      id="business-name"
                      name="business-name"
                      defaultValue={business.name}
                      maxLength={120}
                      required
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="currency">Moneda de operación</FieldLabel>
                    <select
                      id="currency"
                      name="currency"
                      defaultValue={business.currency}
                      disabled={!!business.first_amount_at}
                    >
                      {!currencies.includes(business.currency) && (
                        <option value={business.currency}>{business.currency}</option>
                      )}
                      {currencies.map((currency) => (
                        <option key={currency} value={currency}>
                          {currency} · {currencyNames?.of(currency)}
                        </option>
                      ))}
                    </select>
                    <small>
                      {business.first_amount_at
                        ? "Moneda fijada por la primera operación con importe."
                        : `Precisión según moneda: ${currencyScale(business.currency, business.locale)} decimales.`}
                    </small>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="locale">Formato regional</FieldLabel>
                    <select id="locale" name="locale" defaultValue={business.locale}>
                      <option value="es-CO">Español · Colombia</option>
                      <option value="es-MX">Español · México</option>
                      <option value="es-ES">Español · España</option>
                      <option value="en-US">English · United States</option>
                    </select>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="time-zone">Zona horaria del negocio</FieldLabel>
                    <Input
                      id="time-zone"
                      name="time-zone"
                      defaultValue={business.time_zone}
                      list="business-timezones"
                      required
                    />
                    <datalist id="business-timezones">
                      {Intl.supportedValuesOf("timeZone").map((zone) => (
                        <option key={zone} value={zone} />
                      ))}
                    </datalist>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="day-start">Inicio del día operativo</FieldLabel>
                    <Input
                      id="day-start"
                      name="day-start"
                      type="time"
                      defaultValue={business.operational_day_start.slice(0, 5)}
                      required
                    />
                    <small>La hora agrupa operaciones; no cierra cuentas.</small>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="cash-entry-mode">
                      Forma de registrar el efectivo
                    </FieldLabel>
                    <select
                      id="cash-entry-mode"
                      value={cashEntryMode}
                      onChange={(event) =>
                        setCashEntryMode(event.target.value as "exact" | "received")
                      }
                    >
                      <option value="exact">Cobro rápido con efectivo exacto</option>
                      <option value="received">Capturar efectivo recibido y calcular cambio</option>
                    </select>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="counter-payment-timing">Cobro en mostrador</FieldLabel>
                    <select
                      id="counter-payment-timing"
                      value={counterPaymentTiming}
                      onChange={(event) =>
                        setCounterPaymentTiming(event.target.value as PaymentTiming)
                      }
                    >
                      <option value="before_service">Cobrar antes de entregar</option>
                      <option value="after_service">Cobrar después de entregar</option>
                    </select>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="takeout-payment-timing">Cobro para llevar</FieldLabel>
                    <select
                      id="takeout-payment-timing"
                      value={takeoutPaymentTiming}
                      onChange={(event) =>
                        setTakeoutPaymentTiming(event.target.value as PaymentTiming)
                      }
                    >
                      <option value="before_service">Cobrar antes de entregar</option>
                      <option value="after_service">Cobrar después de entregar</option>
                    </select>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="refund-mode">Reembolsos</FieldLabel>
                    <select
                      id="refund-mode"
                      value={refundMode}
                      onChange={(event) => setRefundMode(event.target.value as RefundMode)}
                    >
                      <option value="disabled">Deshabilitados</option>
                      <option value="total_only">Devolución total</option>
                      <option value="total_and_items">Total, productos y cantidades</option>
                    </select>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="counter-service-tracking">
                      Seguimiento en mostrador
                    </FieldLabel>
                    <select
                      id="counter-service-tracking"
                      value={String(counterServiceTracking)}
                      onChange={(event) => setCounterServiceTracking(event.target.value === "true")}
                    >
                      <option value="true">Preparación y entrega por cantidad</option>
                      <option value="false">Registrar como ya entregado, sin cola</option>
                    </select>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="takeout-service-tracking">
                      Seguimiento para llevar
                    </FieldLabel>
                    <select
                      id="takeout-service-tracking"
                      value={String(takeoutServiceTracking)}
                      onChange={(event) => setTakeoutServiceTracking(event.target.value === "true")}
                    >
                      <option value="true">Preparación y entrega por cantidad</option>
                      <option value="false">Registrar como ya entregado, sin cola</option>
                    </select>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="offline-margin">Margen offline (horas)</FieldLabel>
                    <Input
                      id="offline-margin"
                      name="offline-margin"
                      type="number"
                      min="0"
                      max="48"
                      defaultValue={business.offline_margin_hours}
                      required
                    />
                    <small>Extiende la autorización después del fin del turno.</small>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="offline-hard-limit">Límite offline (horas)</FieldLabel>
                    <Input
                      id="offline-hard-limit"
                      name="offline-hard-limit"
                      type="number"
                      min="12"
                      max="168"
                      defaultValue={business.offline_hard_limit_hours}
                      required
                    />
                    <small>Tope máximo desde la preparación. Base acordada: 72 horas.</small>
                  </Field>
                </div>
                <fieldset className="module-fieldset">
                  <legend>Módulos del negocio</legend>
                  <div className="module-list">
                    {modules.map((item) => {
                      const locked = item.id === "pedidos" && pendingModules.includes("mesas");
                      return (
                        <label className="module-choice" key={item.id}>
                          <input
                            type="checkbox"
                            checked={pendingModules.includes(item.id)}
                            disabled={working || locked}
                            onChange={(event) =>
                              setPendingModules((current) =>
                                event.target.checked
                                  ? [...current, item.id]
                                  : current.filter((id) => id !== item.id),
                              )
                            }
                          />
                          <span>
                            <strong>{item.label}</strong>
                            <small>{item.detail}</small>
                          </span>
                          <Badge variant="outline">
                            {pendingModules.includes(item.id) ? "Activo" : "Desactivado"}
                          </Badge>
                        </label>
                      );
                    })}
                  </div>
                  <p className="small-note">
                    Habilitar un módulo no concede a nadie permiso para operar. Mesas requiere
                    Pedidos; los otros módulos son independientes. La desactivación se bloquea hasta
                    poder comprobar pendientes de todos los dispositivos preparados.
                  </p>
                </fieldset>
                <fieldset className="accent-fieldset">
                  <legend>Acento de identidad</legend>
                  <ToggleGroup
                    aria-label="Acento del negocio"
                    value={[business.accent]}
                    onValueChange={(values) => {
                      if (values[0]) setBusiness({ ...business, accent: values[0] });
                    }}
                  >
                    {["menta", "lavanda", "rosa"].map((tone) => (
                      <ToggleGroupItem key={tone} value={tone}>
                        <span className="accent-dot" data-tone={tone} aria-hidden="true" />
                        {tone[0].toUpperCase() + tone.slice(1)}
                      </ToggleGroupItem>
                    ))}
                  </ToggleGroup>
                </fieldset>
              </form>
            )}
            {canManageTeam && (
              <section id="business-team" className="business-card">
                <div className="business-section-title">
                  <div>
                    <p className="eyebrow">02 / EQUIPO</p>
                    <h2>
                      <Users aria-hidden="true" /> Personas y permisos
                    </h2>
                  </div>
                  <Badge variant="outline">Sin permisos por defecto</Badge>
                </div>
                <p className="small-note">
                  La persona debe tener una cuenta. Añadirla al negocio no habilita acciones.
                </p>
                <form className="inline-form" onSubmit={(event) => void addMember(event)}>
                  <Field>
                    <FieldLabel htmlFor="team-email">Correo de una persona registrada</FieldLabel>
                    <Input
                      id="team-email"
                      type="email"
                      value={memberEmail}
                      onChange={(event) => setMemberEmail(event.target.value)}
                      required
                    />
                  </Field>
                  <Button type="submit" disabled={working}>
                    Añadir al equipo
                  </Button>
                </form>
                <div className="member-list">
                  {members.map((member) => (
                    <article className="member-card" key={member.user_id}>
                      <div className="member-heading">
                        <strong>{member.email || "Invitado"}</strong>
                        {member.user_id === session?.user.id && <Badge variant="outline">Tú</Badge>}
                      </div>
                      <div className="permission-grid">
                        {permissions.map(([id, label]) => (
                          <label key={id}>
                            <input
                              type="checkbox"
                              checked={!!member.permissions[id]}
                              disabled={
                                working ||
                                (member.user_id === session?.user.id &&
                                  id === "team.manage" &&
                                  members.filter((m) => m.permissions["team.manage"]).length === 1)
                              }
                              onChange={(event) =>
                                void changePermission(member, id, event.target.checked)
                              }
                            />
                            <span>{label}</span>
                          </label>
                        ))}
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            )}
            {canManageCatalog && (
              <section id="business-catalog" className="business-card">
                <div className="business-section-title">
                  <div>
                    <p className="eyebrow">03 / CATÁLOGO COMPARTIDO</p>
                    <h2>
                      <PackagePlus aria-hidden="true" /> Productos y precios
                    </h2>
                  </div>
                  <Badge variant="outline">No activa existencias</Badge>
                </div>
                <p className="small-note">
                  Los precios se muestran antes de vender. Vender por importe no exige cantidad
                  física ni control de stock.
                </p>
                <form className="product-form" onSubmit={(event) => void saveProduct(event)}>
                  <Field>
                    <FieldLabel htmlFor="product-name">Producto</FieldLabel>
                    <Input
                      id="product-name"
                      value={productName}
                      onChange={(event) => setProductName(event.target.value)}
                      maxLength={120}
                      required
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="product-price">
                      Precio de venta ({business.currency})
                    </FieldLabel>
                    <Input
                      id="product-price"
                      inputMode="decimal"
                      value={productPrice}
                      onChange={(event) => setProductPrice(event.target.value)}
                      placeholder={business.locale === "en-US" ? "0.00" : "0,00"}
                      required
                    />
                    <small>
                      Máximo {currencyScale(business.currency, business.locale)} decimales; el
                      importe se guarda en unidades menores.
                    </small>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="sale-mode">Cómo se vende</FieldLabel>
                    <select
                      id="sale-mode"
                      value={saleMode}
                      onChange={(event) => setSaleMode(event.target.value)}
                    >
                      <option value="quantity">Por cantidad</option>
                      <option value="amount">Por importe</option>
                    </select>
                  </Field>
                  <div className="product-form-actions">
                    <Button type="submit" disabled={working}>
                      <Check data-icon="inline-start" aria-hidden="true" />
                      {productId ? "Actualizar producto" : "Guardar producto"}
                    </Button>
                    {productId && (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setProductId(null);
                          setProductName("");
                          setProductPrice("");
                        }}
                      >
                        Cancelar edición
                      </Button>
                    )}
                  </div>
                </form>
                <div className="catalog-list">
                  {products
                    .filter((product) => product.active)
                    .map((product) => (
                      <article key={product.id}>
                        <div>
                          <strong>{product.name}</strong>
                          <small>
                            {product.sale_mode === "amount"
                              ? "Venta por importe"
                              : "Venta por cantidad"}
                          </small>
                        </div>
                        <strong>
                          {formatMinorUnits(
                            BigInt(product.price_minor_units),
                            business.currency,
                            business.locale,
                          )}
                        </strong>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setProductId(product.id);
                            setProductName(product.name);
                            setProductPrice(
                              priceInput(
                                BigInt(product.price_minor_units),
                                business.currency,
                                business.locale,
                              ),
                            );
                            setSaleMode(product.sale_mode);
                          }}
                        >
                          Editar
                        </Button>
                      </article>
                    ))}
                </div>
              </section>
            )}
            {!canConfigure &&
              !canManageTeam &&
              !canManageCatalog &&
              !myPermissions["devices.authorize"] &&
              !myPermissions["devices.revoke"] && (
                <section className="business-card">
                  <h2>Acceso de consulta</h2>
                  <p>
                    No tienes permisos de configuración, equipo ni catálogo. Una persona autorizada
                    puede asignarlos desde esta pantalla.
                  </p>
                </section>
              )}
          </>
        )}
        <DeviceSettings
          client={client}
          business={business}
          userId={session?.user.id}
          permissions={myPermissions}
          onDevicesChanged={() => void refreshPendingDevices()}
        />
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
      </main>
    </div>
  );
  return (
    <BusinessFrame business={business} permissions={myPermissions} active="configuracion">
      {content}
    </BusinessFrame>
  );
}
