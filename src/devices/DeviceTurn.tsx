import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { ArrowLeft, Clock3, LockKeyhole, ShieldCheck, ShieldOff, Smartphone } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { createBackendClient, getSessionOrCreateAnonymous } from "@/backend/client";
import "../business/business.css";
import {
  getLocalActiveUser,
  localPinExists,
  readLocalAuthorizations,
  saveLocalAuthorization,
  saveLocalPin,
  setLocalActiveUser,
  verifyLocalPin,
} from "./local-auth";
import type { LocalDeviceAuthorization } from "./local-auth";
import { refreshDeviceAuthorization } from "./refresh-authorization";
import "./devices.css";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const client = url && key ? createBackendClient(url, key) : null;
type DeviceBusiness = {
  id: string;
  name: string;
  time_zone: string;
  offline_margin_hours: number;
  offline_hard_limit_hours: number;
};
type DeviceMember = { user_id: string; email: string | null; permissions: Record<string, boolean> };
type DeviceRow = {
  id: string;
  name: string;
  device_id: string;
  status: string;
  authorized_user_ids: string[];
  expires_at: string;
  turn_ends_at: string;
  lost_reason: string | null;
  acknowledged_at: string | null;
};

function deviceId() {
  const storageKey = "nomos-sync-device-id";
  let id = localStorage.getItem(storageKey);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(storageKey, id);
  }
  return id;
}
function localDateInput(hoursFromNow: number) {
  const date = new Date(Date.now() + hoursFromNow * 60 * 60 * 1000);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}
function errorText(cause: unknown) {
  return cause instanceof Error ? cause.message : "No se pudo completar la operación.";
}

export function DeviceTurn() {
  const [session, setSession] = useState<Session | null>(null);
  const [business, setBusiness] = useState<DeviceBusiness | null>(null);
  const [members, setMembers] = useState<DeviceMember[]>([]);
  const [devices, setDevices] = useState<DeviceRow[]>([]);
  const [cached, setCached] = useState<LocalDeviceAuthorization[]>([]);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("Este celular");
  const [turnEnds, setTurnEnds] = useState(localDateInput(8));
  const [selectedUsers, setSelectedUsers] = useState<string[]>([]);
  const [pins, setPins] = useState<Record<string, string>>({});
  const [pin, setPin] = useState("");
  const [lostDeviceId, setLostDeviceId] = useState<string | null>(null);
  const [lostReason, setLostReason] = useState("");
  const [localUserId, setLocalUserId] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [permissions, setPermissions] = useState<Record<string, boolean>>({});
  const [pinConfigured, setPinConfigured] = useState<Record<string, boolean>>({});
  const [isOnline, setOnline] = useState(navigator.onLine);
  const [now, setNow] = useState(0);
  const [device] = useState(deviceId);
  const localAuthorization = useMemo(
    () => cached.find((item) => item.deviceId === device),
    [cached, device],
  );
  const active = Boolean(
    localAuthorization &&
    localAuthorization.status !== "revoked" &&
    localAuthorization.status !== "lost" &&
    localAuthorization.expiresAt > now,
  );

  useEffect(() => {
    if (!client) return;
    let alive = true;
    void getSessionOrCreateAnonymous(client)
      .then((next) => {
        if (alive) setSession(next);
      })
      .catch((cause: unknown) => {
        if (alive) setError(errorText(cause));
      });
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, next) => {
      if (alive) setSession(next);
    });
    return () => {
      alive = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    const initial = window.setTimeout(() => setNow(Date.now()), 0);
    const interval = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    if (!localAuthorization) return;
    let alive = true;
    void Promise.all(
      localAuthorization.authorizedUsers.map(
        async ({ id }) => [id, await localPinExists(id)] as const,
      ),
    ).then((entries) => {
      if (alive) setPinConfigured(Object.fromEntries(entries));
    });
    return () => {
      alive = false;
    };
  }, [localAuthorization]);

  useEffect(() => {
    const online = () => setOnline(navigator.onLine);
    window.addEventListener("online", online);
    window.addEventListener("offline", online);
    return () => {
      window.removeEventListener("online", online);
      window.removeEventListener("offline", online);
    };
  }, []);

  useEffect(() => {
    if (!client || !session) return;
    let alive = true;
    void (async () => {
      const stored = await readLocalAuthorizations();
      if (alive) setCached(stored);
      const { data: memberships, error: memberError } = await client
        .from("business_members")
        .select("business_id,permissions")
        .eq("user_id", session.user.id)
        .limit(1);
      if (memberError) throw memberError;
      if (!memberships?.length) return;
      const row = memberships[0];
      const granted = row.permissions as Record<string, boolean>;
      if (alive) setPermissions(granted);
      const { data: profile, error: profileError } = await client
        .from("test_businesses")
        .select("id,name,time_zone,offline_margin_hours,offline_hard_limit_hours")
        .eq("id", row.business_id)
        .single();
      if (profileError) throw profileError;
      if (alive) {
        setBusiness(profile);
        setLocalUserId(getLocalActiveUser(profile.id));
      }
      const local = stored.find(
        (item) => item.businessId === row.business_id && item.deviceId === device,
      );
      if (local && navigator.onLine) {
        const updated = await refreshDeviceAuthorization(client, local);
        if (updated) {
          if (alive)
            setCached((items) =>
              items.map((item) =>
                item.businessId === updated.businessId && item.deviceId === updated.deviceId
                  ? updated
                  : item,
              ),
            );
        }
      }
      if (granted["devices.authorize"] || granted["team.manage"]) {
        const team = await client.rpc("list_business_members", { p_business_id: row.business_id });
        if (team.error) throw team.error;
        if (alive) {
          setMembers(team.data as DeviceMember[]);
          setSelectedUsers((ids) => (ids.length ? ids : [session.user.id]));
        }
      }
      if (granted["devices.authorize"] || granted["devices.revoke"]) {
        const result = await client.rpc("list_business_devices", {
          p_business_id: row.business_id,
        });
        if (result.error) throw result.error;
        if (alive) setDevices(result.data as DeviceRow[]);
      }
    })().catch((cause: unknown) => {
      if (alive) setError(errorText(cause));
    });
    return () => {
      alive = false;
    };
  }, [session, notice, device]);

  async function signIn(event: FormEvent) {
    event.preventDefault();
    if (!client) return;
    setWorking(true);
    setError("");
    const { error: loginError } = await client.auth.signInWithPassword({ email, password });
    if (loginError) setError(loginError.message);
    setWorking(false);
  }

  async function prepare(event: FormEvent) {
    event.preventDefault();
    if (
      !client ||
      !business ||
      !permissions["devices.authorize"] ||
      !isOnline ||
      !selectedUsers.length
    )
      return;
    setWorking(true);
    setError("");
    setNotice("");
    const result = await client.rpc("prepare_business_device", {
      p_business_id: business.id,
      p_device_id: device,
      p_name: name.trim(),
      p_user_ids: selectedUsers,
      p_turn_ends_at: new Date(turnEnds).toISOString(),
    });
    if (result.error) setError(result.error.message);
    else {
      const selected = members.filter((member) => selectedUsers.includes(member.user_id));
      const cache: LocalDeviceAuthorization = {
        businessId: business.id,
        deviceId: device,
        authorizationId: result.data.id,
        name: name.trim(),
        expiresAt: new Date(result.data.expires_at).getTime(),
        status: "authorized",
        authorizedUsers: selected.map(({ user_id, email, permissions: grants }) => ({
          id: user_id,
          email: email ?? "Invitado",
          permissions: grants,
        })),
        snapshot: result.data.authorization_snapshot as Record<string, unknown>,
      };
      await saveLocalAuthorization(cache);
      const currentUser = selected.find((person) => person.user_id === session?.user.id);
      if (session && currentUser)
        localStorage.setItem(
          `nomos-sync-device:${session.user.id}`,
          JSON.stringify({
            businessId: business.id,
            canWrite: Boolean(currentUser.permissions["orders.write"]),
            expiresAt: cache.expiresAt,
          }),
        );
      setLocalActiveUser(business.id, null);
      setLocalUserId(null);
      setCached(await readLocalAuthorizations());
      setNotice("Turno preparado. Se guardó la configuración recibida para este celular.");
    }
    setWorking(false);
  }

  async function savePinFor(userId: string) {
    try {
      await saveLocalPin(userId, pins[userId] ?? "");
      setPins((current) => ({ ...current, [userId]: "" }));
      setPinConfigured((current) => ({ ...current, [userId]: true }));
      setNotice("PIN guardado solo en este celular. Se almacenó un verificador, no el PIN.");
    } catch (cause) {
      setError(errorText(cause));
    }
  }

  async function enterLocalSession(event: FormEvent) {
    event.preventDefault();
    if (!localAuthorization) return;
    const userId = await verifyLocalPin(
      pin,
      localAuthorization.authorizedUsers.map((person) => person.id),
    );
    if (!userId) {
      setError("PIN incorrecto o no configurado en este celular.");
      return;
    }
    setLocalActiveUser(localAuthorization.businessId, userId);
    setLocalUserId(userId);
    setPin("");
    setError("");
  }

  async function changeDevice(row: DeviceRow, lost: boolean, reason = "") {
    if (!client || !business) return;
    if (lost && !reason.trim()) return;
    setWorking(true);
    setError("");
    const result = await client.rpc("revoke_business_device", {
      p_business_id: business.id,
      p_device_id: row.id,
      p_lost: lost,
      p_reason: reason,
    });
    if (result.error) setError(result.error.message);
    else {
      setNotice(
        lost
          ? "Celular declarado perdido y revocado. Sus pendientes quedan por revisar si reaparece."
          : "Revocación registrada. El celular la conocerá al reconectar.",
      );
      setLostDeviceId(null);
      setLostReason("");
    }
    setWorking(false);
  }

  if (!client)
    return (
      <main className="device-main">
        <Alert data-tone="error">
          <AlertTitle>Backend sin configurar</AlertTitle>
          <AlertDescription>
            Inicia Supabase local y ejecuta <code>pnpm backend:env</code>.
          </AlertDescription>
        </Alert>
      </main>
    );
  return (
    <div
      className="nomos-shell device-shell"
      data-accent={
        (localAuthorization?.snapshot.business as { accent?: string } | undefined)?.accent ??
        "menta"
      }
    >
      <header className="brand-bar">
        <a href="/configuracion" className="business-brand">
          <ArrowLeft aria-hidden="true" /> Configuración
        </a>
        <Badge variant="outline">Turno offline</Badge>
      </header>
      <main className="device-main">
        <header className="business-heading">
          <div>
            <p className="eyebrow">PREPARACIÓN / VIGENCIA / SESIONES</p>
            <h1>El turno llega a cada celular.</h1>
            <p>
              Se prepara con conexión; el trabajo guardado en el celular permanece allí hasta
              sincronizar.
            </p>
          </div>
          <span className="business-mark">
            <Smartphone aria-hidden="true" />
          </span>
        </header>
        {!session && (
          <section className="business-card">
            <h2>Inicia sesión para preparar o renovar</h2>
            <form onSubmit={(event) => void signIn(event)}>
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="device-email">Correo</FieldLabel>
                  <Input
                    id="device-email"
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    required
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="device-password">Contraseña</FieldLabel>
                  <Input
                    id="device-password"
                    type="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                  />
                </Field>
                <Button type="submit" disabled={working}>
                  Iniciar sesión
                </Button>
              </FieldGroup>
            </form>
          </section>
        )}
        {session && !business && (
          <section className="business-card">
            <h2>Sin negocio asignado</h2>
            <p>
              Una persona del equipo debe añadirte a un negocio antes de autorizar este celular.
            </p>
          </section>
        )}
        {business && (
          <>
            <section className="business-card">
              <div className="business-section-title">
                <div>
                  <p className="eyebrow">01 / AUTORIZAR CELULAR</p>
                  <h2>
                    <ShieldCheck aria-hidden="true" /> Preparar este dispositivo
                  </h2>
                </div>
                <Badge variant="outline">{isOnline ? "Con conexión" : "Sin conexión"}</Badge>
              </div>
              {permissions["devices.authorize"] ? (
                <form onSubmit={(event) => void prepare(event)}>
                  <FieldGroup>
                    <Field>
                      <FieldLabel htmlFor="device-name">Nombre de este celular</FieldLabel>
                      <Input
                        id="device-name"
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        maxLength={120}
                        required
                      />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="turn-ends">Fin del turno</FieldLabel>
                      <Input
                        id="turn-ends"
                        type="datetime-local"
                        value={turnEnds}
                        onChange={(event) => setTurnEnds(event.target.value)}
                        required
                      />
                    </Field>
                    <fieldset className="device-users">
                      <legend>Personas que podrán iniciar sesión con PIN</legend>
                      {members.map((member) => (
                        <label key={member.user_id}>
                          <input
                            type="checkbox"
                            checked={selectedUsers.includes(member.user_id)}
                            onChange={(event) =>
                              setSelectedUsers((current) =>
                                event.target.checked
                                  ? [...current, member.user_id]
                                  : current.filter((id) => id !== member.user_id),
                              )
                            }
                          />
                          <span>{member.email || "Invitado"}</span>
                          <small>
                            {Object.entries(member.permissions)
                              .filter(([, allowed]) => allowed)
                              .map(([permission]) => permission)
                              .join(" · ") || "Solo consulta"}
                          </small>
                        </label>
                      ))}
                    </fieldset>
                    <p className="small-note">
                      Fin de turno + {business.offline_margin_hours} h de margen; límite{" "}
                      {business.offline_hard_limit_hours} h desde preparación. Renovar requiere
                      conexión y permiso.
                    </p>
                    <Button type="submit" disabled={working || !isOnline || !selectedUsers.length}>
                      Preparar turno en este celular
                    </Button>
                  </FieldGroup>
                </form>
              ) : (
                <p>Tu cuenta no tiene permiso para autorizar o renovar celulares.</p>
              )}
            </section>
            {localAuthorization && (
              <section className="business-card">
                <div className="business-section-title">
                  <div>
                    <p className="eyebrow">02 / SESIÓN LOCAL</p>
                    <h2>
                      <LockKeyhole aria-hidden="true" /> Personas autorizadas
                    </h2>
                  </div>
                  <Badge variant={active ? "secondary" : "outline"}>
                    {active ? "Puede operar según permisos" : "Vencido · solo consulta y envío"}
                  </Badge>
                </div>
                {localAuthorization.authorizedUsers.map((person) => (
                  <div className="pin-row" key={person.id}>
                    <div>
                      <strong>{person.email}</strong>
                      <small>
                        {Object.entries(person.permissions)
                          .filter(([, allowed]) => allowed)
                          .map(([permission]) => permission)
                          .join(" · ") || "Solo consulta"}
                      </small>
                    </div>
                    <Input
                      aria-label={`PIN local de ${person.email}`}
                      type="password"
                      inputMode="numeric"
                      pattern="[0-9]{6}"
                      maxLength={6}
                      placeholder="6 dígitos"
                      value={pins[person.id] ?? ""}
                      onChange={(event) =>
                        setPins((current) => ({ ...current, [person.id]: event.target.value }))
                      }
                    />
                    <Button variant="outline" onClick={() => void savePinFor(person.id)}>
                      Guardar PIN
                    </Button>
                    <span className="small-note">
                      {pinConfigured[person.id] ? "PIN configurado" : "Sin PIN"}
                    </span>
                  </div>
                ))}
                {!localUserId ? (
                  <form className="local-login" onSubmit={(event) => void enterLocalSession(event)}>
                    <Field>
                      <FieldLabel htmlFor="local-pin">Entrar con PIN en este celular</FieldLabel>
                      <Input
                        id="local-pin"
                        type="password"
                        inputMode="numeric"
                        pattern="[0-9]{6}"
                        maxLength={6}
                        value={pin}
                        onChange={(event) => setPin(event.target.value)}
                        required
                      />
                    </Field>
                    <Button type="submit">Iniciar sesión local</Button>
                  </form>
                ) : (
                  <div className="local-session">
                    <Badge variant="secondary">
                      Sesión local:{" "}
                      {
                        localAuthorization.authorizedUsers.find(
                          (person) => person.id === localUserId,
                        )?.email
                      }
                    </Badge>
                    <Button
                      variant="outline"
                      onClick={() => {
                        setLocalActiveUser(localAuthorization.businessId, null);
                        setLocalUserId(null);
                      }}
                    >
                      Cambiar persona
                    </Button>
                  </div>
                )}
                <p className="small-note">
                  <Clock3 aria-hidden="true" /> Preparado{" "}
                  {new Date(localAuthorization.expiresAt).toLocaleString()} · operación offline
                  siempre guarda persona y celular en su pendiente. Cerrar sesión no borra
                  pendientes.
                </p>
                <Button
                  variant="outline"
                  onClick={() => {
                    window.location.href = "/viabilidad/sync";
                  }}
                >
                  Sincronizar pendientes
                </Button>
              </section>
            )}
            {(permissions["devices.authorize"] || permissions["devices.revoke"]) && (
              <section className="business-card">
                <div className="business-section-title">
                  <div>
                    <p className="eyebrow">03 / CELULARES DEL NEGOCIO</p>
                    <h2>
                      <Smartphone aria-hidden="true" /> Autorizaciones
                    </h2>
                  </div>
                </div>
                <div className="registered-devices">
                  {devices.map((row) => (
                    <article key={row.id}>
                      <div>
                        <strong>{row.name}</strong>
                        <small>
                          {row.status === "authorized" && new Date(row.expires_at).getTime() <= now
                            ? "Vencido · permite solo consulta y sincronización"
                            : row.status}{" "}
                          · vence {new Date(row.expires_at).toLocaleString()}
                        </small>
                        {row.status === "lost" && <small>Motivo: {row.lost_reason}</small>}
                      </div>
                      {row.status === "authorized" && permissions["devices.revoke"] && (
                        <div className="device-actions">
                          <Button
                            variant="outline"
                            disabled={working}
                            onClick={() => void changeDevice(row, false)}
                          >
                            <ShieldOff data-icon="inline-start" />
                            Revocar
                          </Button>
                          {lostDeviceId === row.id ? (
                            <div className="lost-form">
                              <Input
                                aria-label={`Motivo de pérdida de ${row.name}`}
                                value={lostReason}
                                onChange={(event) => setLostReason(event.target.value)}
                                maxLength={500}
                                placeholder="Motivo de pérdida"
                              />
                              <Button
                                variant="destructive"
                                disabled={working || !lostReason.trim()}
                                onClick={() => void changeDevice(row, true, lostReason)}
                              >
                                Confirmar pérdida
                              </Button>
                              <Button variant="ghost" onClick={() => setLostDeviceId(null)}>
                                Cancelar
                              </Button>
                            </div>
                          ) : (
                            <Button
                              variant="destructive"
                              disabled={working}
                              onClick={() => setLostDeviceId(row.id)}
                            >
                              Declarar perdido
                            </Button>
                          )}
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
        {notice && (
          <Alert role="status" data-tone="success">
            <AlertTitle>Actualizado</AlertTitle>
            <AlertDescription>{notice}</AlertDescription>
          </Alert>
        )}
        {error && (
          <Alert role="alert" data-tone="error">
            <AlertTitle>Revisa el turno</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        <p className="device-footnote">
          La autorización local conserva una copia de la última configuración. Las operaciones
          hechas después de una revocación se revisan al sincronizar; declarar pérdida conserva
          pendientes como no verificados.
        </p>
      </main>
    </div>
  );
}
