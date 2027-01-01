import { Card, CardEyebrow, CardHeader } from "@/components/ui/card";
import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/backend/database-types";
import { Clock3, LockKeyhole, ShieldCheck, ShieldOff, Smartphone } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  getLocalActiveUser,
  localPinExists,
  readLocalAuthorizations,
  saveLocalAuthorization,
  saveLocalPin,
  setLocalActiveUser,
  verifyLocalPin,
} from "./local-authorization";
import type { LocalDeviceAuthorization } from "./local-authorization";
import { refreshDeviceAuthorization } from "./refresh-authorization";
import { attempt } from "@/lib/utils";
import { useOnline } from "@/lib/use-online";

type Props = {
  client: SupabaseClient<Database>;
  business: Pick<
    Database["public"]["Tables"]["test_businesses"]["Row"],
    "id" | "offline_margin_hours" | "offline_hard_limit_hours"
  > | null;
  userId: string | undefined;
  permissions: Record<string, boolean>;
  onDevicesChanged: () => void;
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

type Run = (action: () => Promise<string>) => Promise<void>;
type Business = NonNullable<Props["business"]>;

function grantedList(permissions: Record<string, boolean>) {
  return (
    Object.entries(permissions)
      .filter(([, allowed]) => allowed)
      .map(([permission]) => permission)
      .join(" · ") || "Solo consulta"
  );
}

function PrepareDeviceCard({
  client,
  business,
  device,
  members,
  userId,
  isOnline,
  working,
  run,
  onPrepared,
}: {
  client: SupabaseClient<Database>;
  business: Business;
  device: string;
  members: DeviceMember[];
  userId: string;
  isOnline: boolean;
  working: boolean;
  run: Run;
  onPrepared: () => Promise<void>;
}) {
  const [name, setName] = useState("Este celular");
  const [turnEnds, setTurnEnds] = useState(() => localDateInput(8));
  const [selectedUsers, setSelectedUsers] = useState<string[]>([userId]);

  function prepare(event: FormEvent) {
    event.preventDefault();
    if (!isOnline || !selectedUsers.length) return;
    void run(async () => {
      const result = await client.rpc("prepare_business_device", {
        p_business_id: business.id,
        p_device_id: device,
        p_name: name.trim(),
        p_user_ids: selectedUsers,
        p_turn_ends_at: new Date(turnEnds).toISOString(),
      });
      if (result.error) throw new Error(result.error.message);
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
      const currentUser = selected.find((person) => person.user_id === userId);
      if (currentUser)
        localStorage.setItem(
          `nomos-sync-device:${userId}`,
          JSON.stringify({
            businessId: business.id,
            canWrite: Boolean(currentUser.permissions["orders.write"]),
            expiresAt: cache.expiresAt,
          }),
        );
      setLocalActiveUser(business.id, null);
      await onPrepared();
      return "Turno preparado. Se guardó la configuración recibida para este celular.";
    });
  }

  return (
    <Card>
      <CardHeader>
        <div>
          <CardEyebrow>01 / AUTORIZAR CELULAR</CardEyebrow>
          <h2>
            <ShieldCheck aria-hidden="true" /> Preparar este dispositivo
          </h2>
        </div>
        <Badge variant="outline">{isOnline ? "Con conexión" : "Sin conexión"}</Badge>
      </CardHeader>
      <form onSubmit={prepare}>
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
          <fieldset className="m-0 my-2 grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,260px),1fr))] gap-2.5 border-0 p-0">
            <legend className="col-span-full mb-2 p-0 font-bold">
              Personas que podrán iniciar sesión con PIN
            </legend>
            {members.map((member) => (
              <label
                key={member.user_id}
                className="grid grid-cols-[auto_1fr] items-center gap-x-2.5 gap-y-0.5 rounded-[13px] border border-border p-3"
              >
                <input
                  type="checkbox"
                  className="row-span-2 size-4.5 accent-(--accent-ink)"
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
                <small className="col-start-2 [overflow-wrap:anywhere]">
                  {grantedList(member.permissions)}
                </small>
              </label>
            ))}
          </fieldset>
          <p className="my-3!">
            Fin de turno + {business.offline_margin_hours} h de margen; límite{" "}
            {business.offline_hard_limit_hours} h desde preparación. Renovar requiere conexión y
            permiso.
          </p>
          <Button type="submit" disabled={working || !isOnline || !selectedUsers.length}>
            Preparar turno en este celular
          </Button>
        </FieldGroup>
      </form>
    </Card>
  );
}

function authorizationLabel(active: boolean, status: LocalDeviceAuthorization["status"]) {
  if (active) return "Puede operar según permisos";
  if (status === "lost" || status === "revoked") return "Revocado · no puede operar";
  return "Vencido · solo consulta y envío";
}

function LocalSessionCard({
  authorization,
  active,
  localUserId,
  setLocalUserId,
  maySetPin,
  onNotice,
  onError,
}: {
  authorization: LocalDeviceAuthorization;
  active: boolean;
  localUserId: string | null;
  setLocalUserId: (id: string | null) => void;
  maySetPin: (personId: string) => boolean;
  onNotice: (message: string) => void;
  onError: (message: string) => void;
}) {
  const [pins, setPins] = useState<Record<string, string>>({});
  const [pin, setPin] = useState("");
  const [pinConfigured, setPinConfigured] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let alive = true;
    void Promise.all(
      authorization.authorizedUsers.map(async ({ id }) => [id, await localPinExists(id)] as const),
    ).then((entries) => {
      if (alive) setPinConfigured(Object.fromEntries(entries));
    });
    return () => {
      alive = false;
    };
  }, [authorization]);

  async function savePinFor(personId: string) {
    if (!maySetPin(personId)) return;
    const failure = await attempt(() => saveLocalPin(personId, pins[personId] ?? ""));
    if (failure) return onError(errorText(failure.cause));
    setPins((current) => ({ ...current, [personId]: "" }));
    setPinConfigured((current) => ({ ...current, [personId]: true }));
    onNotice("PIN guardado solo en este celular. Se almacenó un verificador, no el PIN.");
  }

  async function enterLocalSession(event: FormEvent) {
    event.preventDefault();
    const personId = await verifyLocalPin(
      pin,
      authorization.authorizedUsers.map((person) => person.id),
    );
    if (!personId) return onError("PIN incorrecto o no configurado en este celular.");
    setLocalActiveUser(authorization.businessId, personId);
    setLocalUserId(personId);
    setPin("");
    onError("");
  }

  return (
    <Card>
      <CardHeader>
        <div>
          <CardEyebrow>02 / SESIÓN LOCAL</CardEyebrow>
          <h2>
            <LockKeyhole aria-hidden="true" /> Personas autorizadas
          </h2>
        </div>
        <Badge variant={active ? "secondary" : "outline"}>
          {authorizationLabel(active, authorization.status)}
        </Badge>
      </CardHeader>
      {authorization.authorizedUsers.map((person) => (
        <div
          key={person.id}
          data-testid="pin-row"
          className="grid grid-cols-[minmax(0,1fr)_minmax(100px,170px)_auto_auto] items-center gap-3 border-t border-border py-3.5 max-[701px]:grid-cols-[minmax(0,1fr)_auto]"
        >
          <div className="min-w-0 max-[701px]:col-span-full">
            <strong className="block [overflow-wrap:anywhere]">{person.email}</strong>
            <small className="mt-1 [overflow-wrap:anywhere]">
              {grantedList(person.permissions)}
            </small>
          </div>
          {maySetPin(person.id) && (
            <>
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
            </>
          )}
          <span className="my-3 max-[701px]:col-start-2 max-[701px]:row-start-2">
            {pinConfigured[person.id] ? "PIN configurado" : "Sin PIN"}
          </span>
        </div>
      ))}
      {!localUserId ? (
        <form
          className="my-[18px] flex items-end gap-3 max-[701px]:flex-col max-[701px]:items-start"
          onSubmit={(event) => void enterLocalSession(event)}
        >
          <Field className="w-[min(100%,280px)]">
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
        <div className="my-[18px] flex flex-wrap items-center gap-3">
          <Badge variant="secondary">
            Sesión local:{" "}
            {authorization.authorizedUsers.find((person) => person.id === localUserId)?.email}
          </Badge>
          <Button
            variant="outline"
            onClick={() => {
              setLocalActiveUser(authorization.businessId, null);
              setLocalUserId(null);
            }}
          >
            Cambiar persona
          </Button>
        </div>
      )}
      <p className="my-3!">
        <Clock3 aria-hidden="true" /> Preparado {new Date(authorization.expiresAt).toLocaleString()}{" "}
        · operación offline siempre guarda persona y celular en su pendiente. Cerrar sesión no borra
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
    </Card>
  );
}

function DeviceList({
  client,
  business,
  devices,
  canRevoke,
  isOnline,
  working,
  now,
  run,
  onChanged,
}: {
  client: SupabaseClient<Database>;
  business: Business;
  devices: DeviceRow[];
  canRevoke: boolean;
  isOnline: boolean;
  working: boolean;
  now: number;
  run: Run;
  onChanged: () => void;
}) {
  const [lostDeviceId, setLostDeviceId] = useState<string | null>(null);
  const [lostReason, setLostReason] = useState("");
  const disabled = working || !isOnline;

  function changeDevice(row: DeviceRow, lost: boolean, reason = "") {
    if (!canRevoke || !isOnline || (lost && !reason.trim())) return;
    void run(async () => {
      const result = await client.rpc("revoke_business_device", {
        p_business_id: business.id,
        p_device_id: row.id,
        p_lost: lost,
        p_reason: reason,
      });
      if (result.error) throw new Error(result.error.message);
      setLostDeviceId(null);
      setLostReason("");
      onChanged();
      return lost
        ? "Celular declarado perdido y revocado. Sus pendientes quedan por revisar si reaparece."
        : "Revocación registrada. El celular la conocerá al reconectar.";
    });
  }

  return (
    <Card>
      <CardHeader>
        <div>
          <CardEyebrow>03 / CELULARES DEL NEGOCIO</CardEyebrow>
          <h2>
            <Smartphone aria-hidden="true" /> Autorizaciones
          </h2>
        </div>
      </CardHeader>
      <div className="grid gap-3">
        {devices.map((row) => (
          <article
            key={row.id}
            data-testid="registered-device"
            className="flex items-center justify-between gap-3.5 rounded-[14px] border border-border p-3.5 max-[701px]:flex-col max-[701px]:items-start"
          >
            <div className="min-w-0">
              <strong className="block [overflow-wrap:anywhere]">{row.name}</strong>
              <small className="mt-1 [overflow-wrap:anywhere]">
                {row.status === "authorized" && new Date(row.expires_at).getTime() <= now
                  ? "Vencido · permite solo consulta y sincronización"
                  : row.status}{" "}
                · vence {new Date(row.expires_at).toLocaleString()}
              </small>
              {row.status === "lost" && (
                <small className="mt-1 [overflow-wrap:anywhere]">Motivo: {row.lost_reason}</small>
              )}
            </div>
            {row.status === "authorized" && canRevoke && (
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  disabled={disabled}
                  onClick={() => changeDevice(row, false)}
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
                      disabled={disabled || !lostReason.trim()}
                      onClick={() => changeDevice(row, true, lostReason)}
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
                    disabled={disabled}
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
    </Card>
  );
}

function findLocal(
  entries: LocalDeviceAuthorization[],
  device: string,
  businessId: string | undefined,
) {
  return entries.find(
    (item) => item.deviceId === device && (!businessId || item.businessId === businessId),
  );
}

function isActive(authorization: LocalDeviceAuthorization | undefined, now: number) {
  if (!authorization) return false;
  const { status, expiresAt } = authorization;
  return status !== "revoked" && status !== "lost" && expiresAt > now;
}

async function refreshStored(client: SupabaseClient<Database>, businessId: string, device: string) {
  const local = findLocal(await readLocalAuthorizations(), device, businessId);
  return local ? refreshDeviceAuthorization(client, local) : null;
}

async function readTeam(
  client: SupabaseClient<Database>,
  businessId: string,
  withMembers: boolean,
) {
  const [team, result] = await Promise.all([
    withMembers ? client.rpc("list_business_members", { p_business_id: businessId }) : null,
    client.rpc("list_business_devices", { p_business_id: businessId }),
  ]);
  if (team?.error) throw team.error;
  if (result.error) throw result.error;
  return { members: team ? (team.data as DeviceMember[]) : null, devices: result.data };
}

export function DeviceSettings({ client, business, userId, permissions, onDevicesChanged }: Props) {
  const businessId = business?.id;
  const canAuthorize = !!userId && !!permissions["devices.authorize"];
  const canRevoke = !!userId && !!permissions["devices.revoke"];
  const canManage = canAuthorize || canRevoke;
  const [members, setMembers] = useState<DeviceMember[]>([]);
  const [devices, setDevices] = useState<DeviceRow[]>([]);
  const [cached, setCached] = useState<LocalDeviceAuthorization[]>([]);
  const [localUserId, setLocalUserId] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const [authorizationRevision, setAuthorizationRevision] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const isOnline = useOnline();
  const [now, setNow] = useState(0);
  const [device] = useState(deviceId);
  const localAuthorization = useMemo(
    () => findLocal(cached, device, businessId),
    [businessId, cached, device],
  );
  const active = isActive(localAuthorization, now);

  useEffect(() => {
    const initial = window.setTimeout(() => setNow(Date.now()), 0);
    const interval = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    let alive = true;
    void readLocalAuthorizations()
      .then((entries) => {
        if (!alive) return;
        setCached(entries);
        const local = findLocal(entries, device, businessId);
        setLocalUserId(local ? getLocalActiveUser(local.businessId) : null);
      })
      .catch((cause: unknown) => {
        if (alive) setError(errorText(cause));
      });
    return () => {
      alive = false;
    };
  }, [businessId, device]);

  useEffect(() => {
    if (!businessId || !userId || !isOnline) return;
    let alive = true;
    void refreshStored(client, businessId, device)
      .then((updated) => {
        if (!alive || !updated) return;
        setCached((items) =>
          items.map((item) =>
            item.businessId === updated.businessId && item.deviceId === updated.deviceId
              ? updated
              : item,
          ),
        );
      })
      .catch((cause: unknown) => {
        if (alive) setError(errorText(cause));
      });
    return () => {
      alive = false;
    };
  }, [authorizationRevision, businessId, client, device, isOnline, userId]);

  useEffect(() => {
    if (!businessId || !isOnline || !canManage) return;
    let alive = true;
    void readTeam(client, businessId, canAuthorize)
      .then(({ members, devices }) => {
        if (!alive) return;
        if (members) setMembers(members);
        setDevices(devices);
      })
      .catch((cause: unknown) => {
        if (alive) setError(errorText(cause));
      });
    return () => {
      alive = false;
    };
  }, [authorizationRevision, businessId, canAuthorize, canManage, client, isOnline]);

  const run: Run = async (action) => {
    setWorking(true);
    setError("");
    setNotice("");
    const failure = await attempt(async () => setNotice(await action()));
    if (failure) setError(errorText(failure.cause));
    setWorking(false);
  };
  function devicesChanged() {
    setAuthorizationRevision((revision) => revision + 1);
    onDevicesChanged();
  }
  async function prepared() {
    setLocalUserId(null);
    setCached(await readLocalAuthorizations());
    devicesChanged();
  }
  function maySetPin(personId: string) {
    return !!businessId && isOnline && !!userId && (canAuthorize || userId === personId);
  }

  return (
    <section
      id="dispositivos"
      className="grid scroll-mt-[100px] gap-4 [&_[data-slot=card]_[data-slot=field-group]]:gap-4"
      aria-labelledby="device-settings-title"
    >
      <header>
        <h2 id="device-settings-title">Dispositivos</h2>
        <p>
          Administra las autorizaciones de los celulares del negocio o entra con tu PIN en un
          celular ya preparado.
        </p>
      </header>
      {!localAuthorization && (!business || !canAuthorize) && (
        <p>
          Una persona con permiso debe preparar este celular antes de que puedas entrar con PIN.
        </p>
      )}
      {business && canAuthorize && userId && (
        <PrepareDeviceCard
          client={client}
          business={business}
          device={device}
          members={members}
          userId={userId}
          isOnline={isOnline}
          working={working}
          run={run}
          onPrepared={prepared}
        />
      )}
      {localAuthorization && (
        <LocalSessionCard
          authorization={localAuthorization}
          active={active}
          localUserId={localUserId}
          setLocalUserId={setLocalUserId}
          maySetPin={maySetPin}
          onNotice={setNotice}
          onError={setError}
        />
      )}
      {business && canManage && (
        <DeviceList
          client={client}
          business={business}
          devices={devices}
          canRevoke={canRevoke}
          isOnline={isOnline}
          working={working}
          now={now}
          run={run}
          onChanged={devicesChanged}
        />
      )}
      {notice && (
        <Alert role="status" data-tone="success">
          <AlertTitle>Actualizado</AlertTitle>
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      )}
      {error && (
        <Alert role="alert" data-tone="error">
          <AlertTitle>Revisa la configuración de dispositivos</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <p className="py-3.5 text-[12px] text-muted-foreground">
        La autorización local conserva una copia de la última configuración. Las operaciones hechas
        después de una revocación se revisan al sincronizar; declarar pérdida conserva pendientes
        como no verificados.
      </p>
    </section>
  );
}
