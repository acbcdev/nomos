import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { ArrowLeft, Cloud, CloudOff, FileUp, RefreshCw } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import {
  createBackendClient,
  getSession,
  readTestOperations,
  saveTestOperation,
} from "@/backend/client";
import type { Database } from "@/backend/database-types";
import { createLocalStore, type LocalRecord } from "@/local/storage";
import { canDeviceWrite, hasDeviceQuotaRemaining } from "./authorization";
import { getLocalActiveUser, readLocalAuthorizations } from "@/devices/local-authorization";
import type { LocalDeviceAuthorization } from "@/devices/local-authorization";
import { refreshDeviceAuthorization as refreshLocalDeviceAuthorization } from "@/devices/refresh-authorization";
import { attempt } from "@/lib/utils";
import { useOnline } from "@/lib/use-online";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const client = url && key ? createBackendClient(url, key) : null;
const store = createLocalStore("nomos-sync-viability");
const allowance = 5;
const testAuthorizationMs = 30 * 60 * 1000;
type DeviceSetup = { businessId: string; canWrite: boolean; expiresAt: number };
type Membership = { businessId: string; canWrite: boolean };

function setupKey(userId: string) {
  return `nomos-sync-device:${userId}`;
}
function errorMessage(cause: unknown, fallback: string) {
  if (cause instanceof Error) return cause.message;
  if (typeof cause === "object" && cause !== null && "message" in cause)
    return String(cause.message);
  return fallback;
}
async function readBusinessWritePermission(businessId: string, userId: string) {
  if (!client) return false;
  const { data, error } = await client
    .from("business_members")
    .select("can_write")
    .eq("business_id", businessId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  return Boolean(data?.can_write);
}
function getDeviceId() {
  const key = "nomos-sync-device-id";
  let id = localStorage.getItem(key);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(key, id);
  }
  return id;
}

type Run = (fallback: string, action: () => Promise<string | void>) => Promise<void>;
type AckSnapshot =
  Database["public"]["Functions"]["acknowledge_business_device_sync"]["Args"]["p_snapshot"];

function readSetup(userId: string) {
  return JSON.parse(localStorage.getItem(setupKey(userId)) ?? "null") as DeviceSetup | null;
}
function writeSetup(userId: string, setup: DeviceSetup) {
  localStorage.setItem(setupKey(userId), JSON.stringify(setup));
}
function freshSetup(businessId: string): DeviceSetup {
  return { businessId, canWrite: true, expiresAt: Date.now() + testAuthorizationMs };
}

function computeCanWrite(
  authorization: LocalDeviceAuthorization | null,
  setup: DeviceSetup | null,
  now: number,
) {
  if (!authorization) return canDeviceWrite(setup, now);
  const actor = authorization.authorizedUsers.find(
    (person) => person.id === getLocalActiveUser(authorization.businessId),
  );
  return Boolean(
    actor?.permissions["orders.write"] &&
    authorization.expiresAt > now &&
    (!authorization.status || authorization.status === "authorized"),
  );
}

function writeLabel(canWrite: boolean, setup: DeviceSetup | null) {
  if (canWrite) return "Puede registrar";
  if (!setup) return "Solo consulta · prepara este dispositivo para registrar";
  return setup.canWrite ? "Autorización vencida · solo consulta" : "Solo consulta";
}

function recordLabel(status: LocalRecord["status"]) {
  if (status === "sent") return "Enviado";
  return status === "failed" ? "Falló" : "Pendiente";
}

async function sendOperation(operation: LocalRecord) {
  let attachmentPath: string | undefined;
  if (operation.attachment) {
    attachmentPath = `${operation.businessId}/${operation.operationId}`;
    const attachment =
      operation.attachment instanceof Blob
        ? operation.attachment
        : new Blob([operation.attachment.data], { type: operation.attachment.type });
    const { error: uploadError } = await client!.storage
      .from("business-files")
      .upload(attachmentPath, attachment, { upsert: true });
    if (uploadError) throw uploadError;
  }
  const origin =
    operation.authorUserId && operation.originDeviceId && operation.createdAt
      ? {
          originUserId: operation.authorUserId,
          originDeviceId: operation.originDeviceId,
          reportedCreatedAt: operation.createdAt,
        }
      : {};
  await saveTestOperation(client!, {
    operationId: operation.operationId,
    businessId: operation.businessId,
    body: { label: operation.label, ...(attachmentPath ? { attachmentPath } : {}), ...origin },
  });
  await store.updatePending(operation.operationId, {
    status: "sent",
    error: undefined,
    attachmentPath,
  });
}

async function sendPending(businessId: string) {
  const pending = (await store.read()).pending.filter(
    (record) => record.businessId === businessId && record.status !== "sent",
  );
  for (const operation of pending) {
    const failure = await attempt(() => sendOperation(operation));
    if (failure) {
      const reason = errorMessage(failure.cause, "No se pudo enviar.");
      await store.updatePending(operation.operationId, { status: "failed", error: reason });
    }
  }
}

async function mergeRemote(businessId: string) {
  const remote = await readTestOperations(client!, businessId);
  await store.mergeRemote(
    remote.map((operation) => ({
      id: operation.operationId,
      operationId: operation.operationId,
      businessId: operation.businessId,
      label: operation.body.label,
      attachmentPath: operation.body.attachmentPath,
      status: "sent",
    })),
  );
  const snapshot = await store.read();
  const failed = snapshot.pending.filter(
    (record) => record.businessId === businessId && record.status === "failed",
  ).length;
  return { records: snapshot.records, failed };
}

async function acknowledgeSync(
  businessId: string,
  deviceId: string,
  authorization: LocalDeviceAuthorization | null,
) {
  if (authorization?.businessId !== businessId || authorization.configurationRevision === undefined)
    return;
  const { error } = await client!.rpc("acknowledge_business_device_sync", {
    p_business_id: businessId,
    p_device_id: deviceId,
    p_revision: authorization.configurationRevision,
    p_snapshot: authorization.snapshot as AckSnapshot,
  });
  if (error) throw error;
}

function LoginPanel({ busy, run }: { busy: boolean; run: Run }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  function authenticate(createAccount: boolean, event?: FormEvent) {
    event?.preventDefault();
    void run("No se pudo completar la operación.", async () => {
      const result = createAccount
        ? await client!.auth.signUp({ email, password })
        : await client!.auth.signInWithPassword({ email, password });
      if (result.error) throw result.error;
      return createAccount
        ? "Cuenta de prueba creada. Inicia sesión para preparar el negocio."
        : "Sesión iniciada.";
    });
  }
  return (
    <section className="my-4">
      <h2>Preparar una persona de prueba</h2>
      <form onSubmit={(event) => authenticate(false, event)}>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="sync-email">Correo</FieldLabel>
            <Input
              id="sync-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="sync-password">Contraseña</FieldLabel>
            <Input
              id="sync-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
              minLength={8}
            />
          </Field>
          <div className="flex flex-wrap items-center gap-2.5">
            <Button type="submit" disabled={busy}>
              Iniciar sesión
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => authenticate(true)}
            >
              Crear cuenta de prueba
            </Button>
          </div>
        </FieldGroup>
      </form>
      <p>
        Cada dispositivo inicia sesión con una cuenta autorizada. Las credenciales no se guardan en
        esta pantalla.
      </p>
    </section>
  );
}

function CreateBusinessPanel({
  userId,
  busy,
  run,
  onSetup,
}: {
  userId: string;
  busy: boolean;
  run: Run;
  onSetup: (setup: DeviceSetup) => void;
}) {
  const [businessName, setBusinessName] = useState("Negocio de prueba");
  function createBusiness(event: FormEvent) {
    event.preventDefault();
    void run("No se pudo completar la operación.", async () => {
      const { data, error } = await client!.rpc("create_test_business", {
        p_name: businessName.trim(),
      });
      if (error) throw error;
      const next = freshSetup(data);
      writeSetup(userId, next);
      onSetup(next);
      return "Dispositivo preparado para este negocio de prueba.";
    });
  }
  return (
    <section className="my-4">
      <h2>Preparar el negocio sintético</h2>
      <form onSubmit={createBusiness}>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="sync-business">Nombre de prueba</FieldLabel>
            <Input
              id="sync-business"
              value={businessName}
              onChange={(event) => setBusinessName(event.target.value)}
              required
              maxLength={120}
            />
          </Field>
          <Button type="submit" disabled={busy}>
            Crear y autorizar este dispositivo
          </Button>
        </FieldGroup>
      </form>
    </section>
  );
}

function OfflineForm({
  busy,
  quotaLeft,
  run,
  buildRecord,
  onSaved,
}: {
  busy: boolean;
  quotaLeft: boolean;
  run: Run;
  buildRecord: (label: string) => LocalRecord;
  onSaved: (record: LocalRecord) => void;
}) {
  const [label, setLabel] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  function saveOffline(event: FormEvent) {
    event.preventDefault();
    if (!quotaLeft) return;
    const record = buildRecord(label.trim());
    const file = fileInput.current?.files?.[0];
    void run("", async () => {
      const failure = await attempt(async () => {
        if (file) record.attachment = { data: await file.arrayBuffer(), type: file.type };
        await store.save(record);
      });
      if (failure)
        throw new Error(
          "No se guardó la operación ni su archivo. Conserva el formulario e inténtalo de nuevo.",
        );
      onSaved(record);
      setLabel("");
      if (fileInput.current) fileInput.current.value = "";
      return "Operación guardada en este dispositivo. Sigue pendiente hasta que elijas sincronizar.";
    });
  }
  return (
    <section className="my-4">
      <h2>Guardar sin conexión</h2>
      <form onSubmit={saveOffline}>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="sync-label">Etiqueta de operación</FieldLabel>
            <Input
              id="sync-label"
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              required
              maxLength={200}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="sync-file">Archivo privado opcional</FieldLabel>
            <Input id="sync-file" type="file" ref={fileInput} />
            <p>
              <FileUp aria-hidden="true" /> Se conserva localmente y se carga antes de publicar la
              operación.
            </p>
          </Field>
          <Button type="submit" disabled={busy || !label.trim() || !quotaLeft}>
            Guardar en este dispositivo
          </Button>
          {!quotaLeft && (
            <p role="status">Cupo de prueba alcanzado. Sincroniza antes de registrar más.</p>
          )}
        </FieldGroup>
      </form>
    </section>
  );
}

function RecordList({ records, pendingCount }: { records: LocalRecord[]; pendingCount: number }) {
  return (
    <section className="my-4">
      <div>
        <h2>Estado en este dispositivo</h2>
        <Badge variant="outline">{pendingCount} pendientes</Badge>
      </div>
      <Separator />
      <ul className="m-0 mt-2 flex list-none flex-col p-0">
        {records.map((record) => (
          <li
            key={record.operationId}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 border-b border-border py-3.5"
          >
            <div className="flex min-w-0 flex-col gap-1 [overflow-wrap:anywhere]">
              <strong>{record.label}</strong>
              <span className="text-[12px] text-muted-foreground">
                {record.attachment || record.attachmentPath
                  ? "Archivo privado adjunto"
                  : "Sin archivo"}
              </span>
            </div>
            <Badge
              className="text-[12px] text-muted-foreground"
              variant={record.status === "sent" ? "secondary" : "outline"}
            >
              {recordLabel(record.status)}
            </Badge>
            {record.error && (
              <p role="status" className="col-span-full text-[12px] text-muted-foreground">
                {record.error}
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function SyncStatusPanel({
  setup,
  canWrite,
  used,
  pendingCount,
  busy,
  online,
  onPrepare,
  onSync,
}: {
  setup: DeviceSetup | null;
  canWrite: boolean;
  used: number;
  pendingCount: number;
  busy: boolean;
  online: boolean;
  onPrepare: () => void;
  onSync: () => void;
}) {
  return (
    <section className="my-4 flex items-end justify-between gap-5 max-[601px]:flex-col max-[601px]:items-stretch">
      <div>
        <div className="mb-2.5">
          <div>
            <p>{setup ? "DISPOSITIVO PREPARADO" : "DISPOSITIVO SIN PREPARAR"}</p>
            <h2>Operaciones sintéticas</h2>
          </div>
          <Badge variant={canWrite ? "secondary" : "outline"}>{writeLabel(canWrite, setup)}</Badge>
        </div>
        {setup ? (
          <p>
            Cupo local de prueba: {used} de {allowance}. Autorización sintética hasta{" "}
            {new Date(setup.expiresAt).toLocaleTimeString()}.
          </p>
        ) : (
          <p>
            Este dispositivo puede consultar y recibir datos. El inicio de sesión no lo prepara para
            registrar operaciones.
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2.5">
        {!setup && (
          <Button variant="outline" disabled={busy} onClick={onPrepare}>
            Preparar este dispositivo
          </Button>
        )}
        <Button variant="outline" disabled={busy || !online} onClick={onSync}>
          <RefreshCw data-icon="inline-start" aria-hidden="true" />
          Sincronizar ahora · {pendingCount} pendientes
        </Button>
      </div>
    </section>
  );
}

function useSyncDevice() {
  const [error, setError] = useState("");
  const [session, setSession] = useState<Session | null>(null);
  const [setup, setSetup] = useState<DeviceSetup | null>(null);
  const [membership, setMembership] = useState<Membership | null>(null);
  const [deviceAuthorization, setDeviceAuthorization] = useState<LocalDeviceAuthorization | null>(
    null,
  );
  const [records, setRecords] = useState<LocalRecord[]>([]);
  const [now, setNow] = useState(0);
  const [deviceId] = useState(getDeviceId);
  const used = useMemo(
    () => records.filter((record) => record.originDeviceId === deviceId).length,
    [records, deviceId],
  );
  const activeBusinessId = setup?.businessId ?? membership?.businessId;
  const canWrite = computeCanWrite(deviceAuthorization, setup, now);

  useEffect(() => {
    void store.read().then(({ records: saved }) => setRecords(saved));
    if (!client) return;
    const applySession = (next: Session | null) => {
      setSession(next);
      setMembership(null);
      setSetup(next ? readSetup(next.user.id) : null);
    };
    void getSession(client)
      .then(applySession)
      .catch((cause: unknown) => setError(errorMessage(cause, "No se pudo iniciar la sesión.")));
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, next) => applySession(next));
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => setNow(Date.now()), 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!activeBusinessId) return;
    let alive = true;
    void readLocalAuthorizations().then((authorizations) => {
      if (alive)
        setDeviceAuthorization(
          authorizations.find(
            (item) => item.deviceId === deviceId && item.businessId === activeBusinessId,
          ) ?? null,
        );
    });
    return () => {
      alive = false;
    };
  }, [activeBusinessId, deviceId]);

  useEffect(() => {
    if (!deviceAuthorization || deviceAuthorization.expiresAt <= now) return;
    const timer = window.setTimeout(() => setNow(Date.now()), deviceAuthorization.expiresAt - now);
    return () => window.clearTimeout(timer);
  }, [deviceAuthorization, now]);

  const refreshDeviceAuthorization = useCallback(async () => {
    if (!client || !deviceAuthorization || !activeBusinessId) return null;
    const updated = await refreshLocalDeviceAuthorization(client, deviceAuthorization);
    if (updated) setDeviceAuthorization(updated);
    return updated;
  }, [deviceAuthorization, activeBusinessId]);

  useEffect(() => {
    const update = () =>
      void refreshDeviceAuthorization().catch((cause) =>
        setError(errorMessage(cause, "No se pudo actualizar la autorización del celular.")),
      );
    window.addEventListener("online", update);
    return () => window.removeEventListener("online", update);
  }, [refreshDeviceAuthorization]);

  useEffect(() => {
    if (!setup || setup.expiresAt <= now) return;
    const timer = window.setTimeout(() => setNow(Date.now()), setup.expiresAt - now);
    return () => window.clearTimeout(timer);
  }, [setup, now]);

  useEffect(() => {
    if (!client || !session) return;
    let ignore = false;
    void Promise.resolve(
      client
        .from("business_members")
        .select("business_id,can_write")
        .eq("user_id", session.user.id)
        .limit(1)
        .maybeSingle(),
    )
      .then(({ data, error: loadError }) => {
        if (ignore) return;
        if (loadError) throw loadError;
        const nextMembership = data
          ? { businessId: data.business_id, canWrite: data.can_write }
          : null;
        setMembership(nextMembership);
        const cached = readSetup(session.user.id);
        if (cached) {
          const next = {
            ...cached,
            canWrite: Boolean(
              nextMembership?.canWrite && nextMembership.businessId === cached.businessId,
            ),
          };
          writeSetup(session.user.id, next);
          setSetup(next);
        }
      })
      .catch(() => {
        if (ignore) return;
        setError(
          "No se pudo verificar el permiso con el servidor. Se conserva la preparación local; sincroniza para confirmar su vigencia.",
        );
      });
    return () => {
      ignore = true;
    };
  }, [session]);

  return {
    error,
    setError,
    session,
    setSession,
    setup,
    setSetup,
    membership,
    setMembership,
    deviceAuthorization,
    records,
    setRecords,
    deviceId,
    used,
    activeBusinessId,
    canWrite,
    refreshDeviceAuthorization,
  };
}

export function SyncViability() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const online = useOnline();
  const {
    error,
    setError,
    session,
    setSession,
    setup,
    setSetup,
    membership,
    setMembership,
    deviceAuthorization,
    records,
    setRecords,
    deviceId,
    used,
    activeBusinessId,
    canWrite,
    refreshDeviceAuthorization,
  } = useSyncDevice();

  const run: Run = async (fallback, action) => {
    setBusy(true);
    setError("");
    setMessage("");
    const failure = await attempt(async () => {
      const next = await action();
      if (next) setMessage(next);
    });
    if (failure) setError(errorMessage(failure.cause, fallback));
    setBusy(false);
  };

  function prepareDevice() {
    if (!session || !membership) return;
    void run("No se pudo comprobar el permiso.", async () => {
      const allowed = await readBusinessWritePermission(membership.businessId, session.user.id);
      if (!allowed) {
        setMembership({ ...membership, canWrite: false });
        throw new Error(
          "Este dispositivo quedó en consulta. No se modificaron los datos pendientes.",
        );
      }
      const next = freshSetup(membership.businessId);
      writeSetup(session.user.id, next);
      setSetup(next);
      return "Dispositivo preparado para este negocio de prueba.";
    });
  }

  function buildRecord(label: string): LocalRecord {
    const preparedDevice =
      deviceAuthorization?.businessId === activeBusinessId ? deviceId : undefined;
    const localActor = deviceAuthorization?.authorizedUsers.find(
      (person) => person.id === getLocalActiveUser(deviceAuthorization.businessId),
    );
    const preparedActor = preparedDevice ? (localActor?.id ?? session?.user.id) : undefined;
    return {
      id: crypto.randomUUID(),
      operationId: crypto.randomUUID(),
      businessId: activeBusinessId!,
      ...(preparedDevice && preparedActor
        ? {
            originDeviceId: preparedDevice,
            authorUserId: preparedActor,
            createdAt: new Date().toISOString(),
          }
        : {}),
      label,
      status: "pending",
    };
  }

  async function confirmPermission(businessId: string, userId: string) {
    const writeConfirmed = await readBusinessWritePermission(businessId, userId);
    setMembership({ businessId, canWrite: writeConfirmed });
    if (setup?.businessId === businessId) {
      const refreshed = {
        ...setup,
        canWrite: writeConfirmed,
        expiresAt: writeConfirmed ? Date.now() + testAuthorizationMs : setup.expiresAt,
      };
      setSetup(refreshed);
      writeSetup(userId, refreshed);
    }
    return writeConfirmed;
  }

  async function synchronize() {
    const businessId = activeBusinessId;
    if (!session || !businessId) return;
    setBusy(true);
    setError("");
    setMessage("");
    const prepared = deviceAuthorization?.businessId === businessId;
    let currentDeviceAuthorization = deviceAuthorization;
    const refreshFailure = await attempt(async () => {
      if (prepared)
        currentDeviceAuthorization =
          (await refreshDeviceAuthorization()) ?? currentDeviceAuthorization;
    });
    if (refreshFailure)
      setError(
        errorMessage(refreshFailure.cause, "No se pudo actualizar la autorización del celular."),
      );
    let writeConfirmed = false;
    const permissionFailure = await attempt(async () => {
      writeConfirmed = await confirmPermission(businessId, session.user.id);
    });
    if (permissionFailure) {
      setError(errorMessage(permissionFailure.cause, "No se pudo comprobar el permiso."));
      setBusy(false);
      return;
    }
    const canSendPending = prepared || (writeConfirmed && setup?.businessId === businessId);
    const sendFailure = await attempt(async () => {
      if (canSendPending) await sendPending(businessId);
    });
    if (sendFailure)
      setError(errorMessage(sendFailure.cause, "No se pudieron enviar las operaciones."));
    const mergeFailure = await attempt(async () => {
      const { records: merged, failed } = await mergeRemote(businessId);
      setRecords(merged);
      if (failed === 0) await acknowledgeSync(businessId, deviceId, currentDeviceAuthorization);
      setMessage(
        failed
          ? `Sincronización terminada con ${failed} operación(es) pendientes de reintento.`
          : "Sincronización completada. Los datos recibidos se combinaron con los guardados en este dispositivo.",
      );
    });
    if (mergeFailure) {
      const reason = errorMessage(mergeFailure.cause, "No se pudo sincronizar.");
      setError(`No se pudo completar la sincronización: ${reason}`);
    }
    setBusy(false);
  }

  async function signOut() {
    await client?.auth.signOut();
    setSession(null);
    setSetup(null);
    setMembership(null);
  }

  const deviceRecords = records.filter((record) => record.businessId === activeBusinessId);
  const pendingCount = deviceRecords.filter((record) => record.status !== "sent").length;
  const hasBusiness = Boolean(setup || membership);

  return (
    <div>
      <main className="mx-auto max-w-[820px] pb-9 [&_h2]:text-[22px] [&_h2]:tracking-[-0.5px]">
        <a className="text-[18px] font-[650] text-(--ivory)" href="/">
          <ArrowLeft aria-hidden="true" /> Nomos / Inicio
        </a>
        <header>
          <div>
            <p>05 / VIABILIDAD</p>
            <h1>Sincronización manual</h1>
            <p>Prueba sintética de operaciones y archivos entre dispositivos.</p>
          </div>
          <Badge variant="outline" className="flex gap-1.5">
            {online ? <Cloud aria-hidden="true" /> : <CloudOff aria-hidden="true" />}
            {online ? "Con conexión" : "Sin conexión"}
          </Badge>
        </header>
        {!client ? (
          <Alert data-tone="error">
            <AlertTitle>Falta configuración local</AlertTitle>
            <AlertDescription>
              Configura Supabase en <code>.env.local</code> para preparar esta prueba.
            </AlertDescription>
          </Alert>
        ) : !session ? (
          <LoginPanel busy={busy} run={run} />
        ) : !hasBusiness ? (
          <CreateBusinessPanel userId={session.user.id} busy={busy} run={run} onSetup={setSetup} />
        ) : (
          <>
            <SyncStatusPanel
              setup={setup}
              canWrite={canWrite}
              used={used}
              pendingCount={pendingCount}
              busy={busy}
              online={online}
              onPrepare={prepareDevice}
              onSync={() => void synchronize()}
            />
            {canWrite && (
              <OfflineForm
                busy={busy}
                quotaLeft={hasDeviceQuotaRemaining(used, allowance)}
                run={run}
                buildRecord={buildRecord}
                onSaved={(record) => setRecords((current) => [...current, record])}
              />
            )}
            <RecordList records={deviceRecords} pendingCount={pendingCount} />
            <div className="flex flex-wrap items-center gap-2.5">
              <span>Sesión: {session.user.email}</span>
              <Button variant="ghost" onClick={() => void signOut()}>
                Cerrar sesión
              </Button>
            </div>
          </>
        )}
        {message && (
          <Alert role="status" data-tone="success">
            <AlertDescription>{message}</AlertDescription>
          </Alert>
        )}
        {error && (
          <Alert role="alert" data-tone="error">
            <AlertTitle>Revisa la operación</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
      </main>
    </div>
  );
}
